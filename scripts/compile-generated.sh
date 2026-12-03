#!/usr/bin/env bash
# Compile the Java YAMG generates against YAMS from source, and run every YAMS robot in simulation.
#
# Usage: scripts/compile-generated.sh <render dir> <YAMS checkout> [combination] [shard/shards] [robots]
#
# With a combination (such as yams-v3), only that one is built. With a shard, such as 2/3, only every
# third robot starting from the second is built and run, so CI can split the robots across runners.
# Robots is all (the default), nova for only the Thrifty Nova robots, or no-nova for the rest. A
# simulated Nova waits on its factory reset when it is made, so CI runs those robots on their own,
# last, with a longer timeout. RUN_TIMEOUT sets each robot's timeout in seconds, 3 by default.
#
# The render dir is what the generator test writes with YAMG_RENDER_DIR set: a folder for each
# output and command framework (vendor-v2, yams-v3, ...), each with every mechanism, and a folder
# for each mechanism's robot files. Each folder becomes a project in the YAMS checkout's
# examples/generated, built from the YAMS examples' skeleton, whose build.gradle compiles YAMS from
# the checkout's source. Each robot's files get their own package, so every Robot compiles in one
# project. The classes they use from the WPILib templates are stubbed.
#
# YAMS checks its configuration when a mechanism is made, and throws when it is wrong, so the YAMS
# robots are also run: each gets a test that makes the Robot, then runs it briefly enabled in teleop
# and disabled in simulation, and fails on any exception or when it takes over 3 seconds. The skeleton runs each test in its own JVM,
# since every robot uses the same CAN IDs.
set -euo pipefail

script_dir=$(cd "$(dirname "$0")" && pwd)
render=$(cd "$1" && pwd)
yams=$(cd "$2" && pwd)
only=${3:-}
shard=${4:-1/1}
shard_index=${shard%/*}
shard_count=${shard#*/}
robot_filter=${5:-all}
run_timeout=${RUN_TIMEOUT:-3}
failed=()

# The classes the robot files use from the WPILib Command v2 and v3 Robot templates.
write_stubs() {
  local java=$1 framework=$2
  if [ "$framework" = v2 ]; then
    mkdir -p "$java/commands" "$java/subsystems"
    cat > "$java/Constants.java" <<'EOF'
package first.robot;

public final class Constants {
  public static final class OperatorConstants {
    public static final int DRIVER_CONTROLLER_PORT = 0;
  }
}
EOF
    cat > "$java/subsystems/ExampleSubsystem.java" <<'EOF'
package first.robot.subsystems;

import org.wpilib.command2.SubsystemBase;

public class ExampleSubsystem extends SubsystemBase {
  public boolean exampleCondition() {
    return false;
  }
}
EOF
    cat > "$java/commands/ExampleCommand.java" <<'EOF'
package first.robot.commands;

import first.robot.subsystems.ExampleSubsystem;
import org.wpilib.command2.Command;

public class ExampleCommand extends Command {
  public ExampleCommand(ExampleSubsystem subsystem) {
    addRequirements(subsystem);
  }
}
EOF
    cat > "$java/commands/Autos.java" <<'EOF'
package first.robot.commands;

import first.robot.subsystems.ExampleSubsystem;
import org.wpilib.command2.Command;

public final class Autos {
  public static Command exampleAuto(ExampleSubsystem subsystem) {
    return new ExampleCommand(subsystem);
  }
}
EOF
  else
    mkdir -p "$java/constants" "$java/mechanisms"
    cat > "$java/constants/DriverConstants.java" <<'EOF'
package first.robot.constants;

public final class DriverConstants {
  public static final int DRIVER_CONTROLLER_PORT = 0;
}
EOF
    cat > "$java/mechanisms/ExampleMechanism.java" <<'EOF'
package first.robot.mechanisms;

import org.wpilib.command3.Mechanism;

public class ExampleMechanism implements Mechanism {}
EOF
  fi
}

# A test that makes the robot and runs it in simulation, failing on any exception: from the Robot's
# constructor, the robot loop, or another thread such as the simulation Notifier.
write_run_test() {
  local folder=$1 package=$2
  cat > "$folder/RunsInSimulationTest.java" <<EOF
package first.robot.robots.$package;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.wpilib.hardware.hal.HAL;
import org.wpilib.hardware.hal.RobotMode;
import org.wpilib.simulation.DriverStationSim;
import org.wpilib.simulation.SimHooks;

class RunsInSimulationTest {
  @Test
  // YAMS's checks are nearly instant, so a robot that takes longer is stuck. On its own thread, the
  // timeout fails the test even when the robot is stuck in native code.
  @Timeout(value = $run_timeout, unit = TimeUnit.SECONDS, threadMode = Timeout.ThreadMode.SEPARATE_THREAD)
  void runsWithoutErrors() throws Throwable {
    List<Throwable> errors = new CopyOnWriteArrayList<>();
    Thread.setDefaultUncaughtExceptionHandler((thread, error) -> errors.add(error));
    assertTrue(HAL.initialize());
    DriverStationSim.resetData();
    // YAMS throws here when the mechanism's configuration is wrong. Made before pausing the
    // simulation's time, as the YAMS examples' tests do: a Thrifty Nova's factory reset waits on
    // that clock, and would wait forever.
    Robot robot = new Robot();
    SimHooks.pauseTiming();
    Thread loop = new Thread(() -> {
      try {
        robot.startCompetition();
      } catch (Throwable error) {
        errors.add(error);
      }
    });
    // A stuck robot loop must not keep the JVM running after the test.
    loop.setDaemon(true);
    loop.start();
    try {
      SimHooks.waitForProgramStart();
      DriverStationSim.setDsAttached(true);
      DriverStationSim.setRobotMode(RobotMode.TELEOPERATED);
      DriverStationSim.setEnabled(true);
      DriverStationSim.notifyNewData();
      step(0.5);
      DriverStationSim.setEnabled(false);
      DriverStationSim.notifyNewData();
      step(0.2);
    } finally {
      robot.endCompetition();
      loop.join(500);
      robot.close();
      SimHooks.resumeTiming();
    }
    if (!errors.isEmpty()) {
      Throwable first = errors.get(0);
      errors.stream().skip(1).forEach(first::addSuppressed);
      throw first;
    }
  }

  private static void step(double seconds) {
    for (int i = 0; i < Math.round(seconds / 0.02); i++) {
      SimHooks.stepTiming(0.02);
    }
  }
}
EOF
}

# Run a Gradle task, through the Maven Central mirror. A build that fails only on a download, such as
# a 429 Too Many Requests, is tried again, up to three times in all.
gradle_with_retries() {
  local project=$1 task=$2 log attempt
  log=$(mktemp)
  for attempt in 1 2 3; do
    if (cd "$project" && ./gradlew "$task" --no-daemon --console=plain --init-script "$script_dir/maven-mirror.gradle") 2>&1 | tee "$log"; then
      rm -f "$log"
      return 0
    fi
    if ! grep -qE "Could not resolve|Could not GET|Could not download|status code 429|Read timed out" "$log" || [ "$attempt" = 3 ]; then
      rm -f "$log"
      return 1
    fi
    echo "Gradle could not download a dependency. Trying again in $((attempt * 30)) seconds."
    sleep $((attempt * 30))
  done
}

for combo in "$render"/*/; do
  name=$(basename "$combo")
  if [ -n "$only" ] && [ "$name" != "$only" ]; then
    continue
  fi
  framework=${name##*-}
  commands=$([ "$framework" = v3 ] && echo commands3 || echo commands2)
  skeleton="$yams/examples/$commands/simple_robot-2027"
  # Two levels below the YAMS checkout, where the skeleton's build.gradle finds YAMS's source.
  project="$yams/examples/generated/yamg-$name"
  java="$project/src/main/java/first/robot"

  # Run the YAMS robots. Vendor code is only compiled.
  run=$([ "${name%%-*}" = yams ] && echo true || echo false)

  rm -rf "$project"
  mkdir -p "$java"
  cp -r "$skeleton"/{build.gradle,settings.gradle,gradlew,gradlew.bat,gradle,vendordeps,.wpilib} "$project"/
  for folder in mechanisms subsystems; do
    if [ -d "$combo/$folder" ]; then
      cp -r "$combo/$folder" "$java/"
    fi
  done
  write_stubs "$java" "$framework"
  robots=0
  index=0
  for robot in "$combo"/robots/*/; do
    case "$robot_filter:$(basename "$robot")" in
      nova:*ThriftyNova*|no-nova:*ThriftyNova*) [ "$robot_filter" = nova ] || continue ;;
      nova:*) continue ;;
    esac
    index=$((index + 1))
    if [ $(((index - 1) % shard_count + 1)) -ne "$shard_index" ]; then
      continue
    fi
    robots=$((robots + 1))
    package=$(basename "$robot")
    mkdir -p "$java/robots/$package"
    for file in "$robot"*.java; do
      sed "s/^package first\.robot;/package first.robot.robots.$package;/" "$file" > "$java/robots/$package/$(basename "$file")"
    done
    if [ "$run" = true ]; then
      mkdir -p "$project/src/test/java/first/robot/robots/$package"
      write_run_test "$project/src/test/java/first/robot/robots/$package" "$package"
    fi
  done

  chmod +x "$project/gradlew"
  if [ "$run" = true ]; then
    # Run the robots' tests side by side, each still in its own JVM.
    cat >> "$project/build.gradle" <<'EOF'

test {
    maxParallelForks = Runtime.runtime.availableProcessors()
    // Show each robot that fails, with its full exception.
    testLogging {
        events 'passed', 'failed'
        exceptionFormat 'full'
    }
}
EOF
    echo "::group::Compile $name and run $robots of its robots ($robot_filter) in simulation, shard $shard, ${run_timeout} s each"
    task=test
  else
    echo "::group::Compile $name ($robots robots, shard $shard)"
    task=compileJava
  fi
  if gradle_with_retries "$project" "$task"; then
    echo "::endgroup::"
  else
    echo "::endgroup::"
    echo "::error::The generated $name code does not compile, or a robot fails in simulation, against YAMS master."
    failed+=("$name")
  fi
done

if [ ${#failed[@]} -gt 0 ]; then
  echo "Failed: ${failed[*]}"
  exit 1
fi
echo "Everything built, and every YAMS robot it ran passed in simulation."
