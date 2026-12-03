<h1 align="center">YAMG</h1>

<p align="center"><b>Yet Another Mechanisms Generator</b><br>
Fill in a form. Get working, simulated code for your mechanism.</p>

<p align="center">
  <a href="https://github.com/Yet-Another-Software-Suite/yamg/actions/workflows/build.yml"><img src="https://github.com/Yet-Another-Software-Suite/yamg/actions/workflows/build.yml/badge.svg" alt="Build and Test"></a>
  <a href="https://github.com/Yet-Another-Software-Suite/yamg/actions/workflows/compile-generated.yml"><img src="https://github.com/Yet-Another-Software-Suite/yamg/actions/workflows/compile-generated.yml/badge.svg" alt="Generated code compiles and runs"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue" alt="License: GPL-3.0"></a>
</p>

<p align="center">
  <a href="https://yamg.yassrobotics.com"><b>Open YAMG</b></a> ·
  <a href="docs/user-guide.md">User Guide</a> ·
  <a href="https://yams.yassrobotics.com">YAMS Docs</a> ·
  <a href="https://yamg.yassrobotics.com/2026/">2026 version</a>
</p>

---

YAMG is a free web tool that writes the Java code for your FRC robot's mechanisms: elevators, arms, pivots, turrets and flywheels. Describe your mechanism in a form, watch it move in the built-in simulation, and download code ready to drop into a WPILib 2027 project.

<p align="center"><img src="docs/images/yamg-generated-code.png" alt="YAMG with an elevator described in the form on the left, and its generated Java subsystem on the right, with Copy, Save File, Copy Link and Download All buttons." width="900"></p>

## Why YAMG?

- **Working code in minutes.** No blank file. The code is a complete subsystem with commands, simulation and telemetry.
- **See it before you build it.** The simulation shows how your mechanism moves with your gearing, limits and gains.
- **Your hardware.** REV SPARK MAX and SPARK Flex, CTRE TalonFX and TalonFXS, and the Thrifty Nova, with the motors that go with them.
- **Learn by reading it.** The generated code is plain, commented Java you can read, change and own.
- **Share your setup.** A share link saves your whole form, so a teammate or mentor can open the same mechanism.

## See it move

The simulation runs your mechanism with the gearing, limits and gains from the form. Drag the slider to a new target, and the graph shows the mechanism's position and current as it gets there.

<p align="center"><img src="docs/images/yamg-simulation.png" alt="The Simulation tab: an arm swung up to its 30 degree target, beside a graph of its angle settling on the setpoint and the motor's current." width="900"></p>

## Pick your hardware

Choose your motor controller and motor, then set the gearing, brake mode, ramp rates and current limits.

<p align="center"><img src="docs/images/yamg-motor-controllers.png" alt="The Motor Configuration section with the motor controller list open: SparkMAX, SparkFlex, TalonFX, TalonFXS and ThriftyNova." width="400"></p>

## How to use it

1. **Open [yamg.yassrobotics.com](https://yamg.yassrobotics.com).**
2. **Fill in your mechanism:** its type, motor, gearing, limits and gains.
3. **Try it** in the simulation and adjust until it behaves.
4. **Download All**, and add the files to a project made from the WPILib 2027 Commands v2 or v3 template.

By default the code uses [YAMS](https://github.com/Yet-Another-Software-Suite/YAMS), which adds live tuning. Turn **Use YAMS** off for plain code that uses only WPILib and your motor vendor's library. The [User Guide](docs/user-guide.md) explains every field.

YAMG also runs on the SystemCore: install its package from the SystemCore web interface, and open it from the robot at `http://<systemcore>:5814/`.

---

## Development

YAMG is a Next.js site. You need Node.js 18 or newer and pnpm.

```bash
gh repo clone Yet-Another-Software-Suite/yamg
cd yamg
pnpm install
pnpm dev     # http://localhost:3000
pnpm test    # unit tests
```

### Project layout

- `app/`: Next.js pages
- `components/`: the form, simulation and code views
- `lib/`: code generation and simulation logic
- `public/templates/`: Handlebars templates, one set per output (`vendor` or `yams`), command framework (`v2` or `v3`) and mechanism, plus each motor controller's partials in `controllers/`
- `systemcore/`: the SystemCore package: control scripts, systemd units, the web server and the tile image
- `tests/`: unit tests, including one that renders every combination YAMG offers

### Checks

- **YAMG Build & Test** runs the unit tests and builds the site.
- **Compile and Run Generated Java** renders every combination, compiles it against YAMS `master`, and runs each YAMS robot in simulation. It also runs weekly, so a YAMS change that breaks the generated code shows up even when YAMG hasn't changed.

### Deployment

- **The site:** the **YAMG Deploy** workflow builds and publishes it after `main` passes its tests.
  - [yamg.yassrobotics.com](https://yamg.yassrobotics.com) is the 2027 YAMG, from `main`.
  - [yamg.yassrobotics.com/2026](https://yamg.yassrobotics.com/2026/) is the 2026 YAMG, from the `2026` branch. After pushing to `2026`, run the workflow by hand from the **Actions** tab. To build the 2026 site locally, set `NEXT_PUBLIC_BASE_PATH=/2026`.
  - For a new season, add its path in `.github/workflows/deploy.yml` and `components/season-switch.tsx`.
- **The SystemCore package:** `build-ipk.yml` builds it with `NEXT_PUBLIC_SYSTEMCORE=1` on every push and pull request.
  - The deploy serves it beside the site, behind the **Download for SystemCore** button.
  - `release.yml`, run by hand, attaches a versioned package to a GitHub release.

More detail is in [docs/](docs/):
- [Deployment Guide](docs/deployment.md)
- [Hardware Configuration Guide](docs/hardware-configuration.md)
- [Simulation Development Guide](docs/simulation-development.md)

## Contributing

Pull requests are welcome. Base them on `main`, and run `pnpm test` before opening one.

## Related projects

- [**YAMS**](https://github.com/Yet-Another-Software-Suite/YAMS): the mechanism library YAMG's code uses by default.
- [**YAGSL**](https://github.com/Yet-Another-Software-Suite/YAGSL): swerve drives from a JSON config, made with [config.yagsl.com](https://config.yagsl.com).

## License

YAMG is licensed under the [GNU General Public License v3.0](LICENSE).
