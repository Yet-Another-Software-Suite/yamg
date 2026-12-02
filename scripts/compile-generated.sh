#!/usr/bin/env bash
# Compile the Java YAMG generates against YAMS from source.
#
# Usage: scripts/compile-generated.sh <render dir> <YAMS checkout>
#
# The render dir is what the generator test writes with YAMG_RENDER_DIR set: a folder for each
# output and command framework (vendor-v2, yams-v3, ...), each with every mechanism, and a folder
# for each mechanism's robot files. Each folder becomes a project in the YAMS checkout's
# examples/generated, built from the YAMS examples' skeleton, whose build.gradle compiles YAMS from
# the checkout's source. Each robot's files get their own package, so every Robot compiles in one
# project. The classes they use from the WPILib templates are stubbed.
set -euo pipefail

render=$(cd "$1" && pwd)
yams=$(cd "$2" && pwd)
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

for combo in "$render"/*/; do
  name=$(basename "$combo")
  framework=${name##*-}
  commands=$([ "$framework" = v3 ] && echo commands3 || echo commands2)
  skeleton="$yams/examples/$commands/simple_robot-2027"
  # Two levels below the YAMS checkout, where the skeleton's build.gradle finds YAMS's source.
  project="$yams/examples/generated/yamg-$name"
  java="$project/src/main/java/first/robot"

  rm -rf "$project"
  mkdir -p "$java"
  cp -r "$skeleton"/{build.gradle,settings.gradle,gradlew,gradlew.bat,gradle,vendordeps,.wpilib} "$project"/
  for folder in mechanisms subsystems; do
    if [ -d "$combo/$folder" ]; then
      cp -r "$combo/$folder" "$java/"
    fi
  done
  write_stubs "$java" "$framework"
  for robot in "$combo"/robots/*/; do
    package=$(basename "$robot")
    mkdir -p "$java/robots/$package"
    for file in "$robot"*.java; do
      sed "s/^package first\.robot;/package first.robot.robots.$package;/" "$file" > "$java/robots/$package/$(basename "$file")"
    done
  done

  echo "::group::Compile $name ($(ls "$combo/robots" | wc -l) robots)"
  chmod +x "$project/gradlew"
  if (cd "$project" && ./gradlew compileJava --no-daemon --console=plain -q); then
    echo "::endgroup::"
  else
    echo "::endgroup::"
    echo "::error::The generated $name code does not compile against YAMS master."
    failed+=("$name")
  fi
done

if [ ${#failed[@]} -gt 0 ]; then
  echo "Failed to compile: ${failed[*]}"
  exit 1
fi
echo "All generated code compiles."
