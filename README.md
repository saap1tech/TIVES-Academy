# Fahim

Open **Start Fahim.command** on macOS or run `python3 serve.py --open`. The app runs at [http://127.0.0.1:8784](http://127.0.0.1:8784) with Python 3.9+ and the included web build. Models, fonts and instrument audio run locally. Desktop Chrome supports the broadest set of voice, WebGL and USB features.

For TIVES Academy, see the [Open edX setup and draft course import](openedx/README.md).

## Work at a bench

Walk with **WASD**, hold **Shift** for slower movement, and drag to look. **Mouse look** captures the pointer until **Esc**. Press **E** at a nearby bench or travel there from **Station map**. At a bench, **A/D** strafe, **W/S** or the scroll wheel lean, and clicking a part focuses it. Touch supports dragging to look and pinching to lean.

Click a switch, hold a press, and drag a door, carrier or valve. Double-click or press and hold a dial for precision. Double-click other parts for a close-up and press **Esc** to pull back. Right-drag to pan. **Tab** selects parts, the **arrow keys** adjust the selection, and **Enter** operates it or opens its precision setting. **Clipboard → Find part** offers controls by name.

Drag a sample to a socket or a clear spot on the bench. The sample box carries two items. Dropping foil on the floor contaminates it. Use **Reset bench** in Learn or Practice after the instrument has cooled and vented.

The clock offers **Pause**, **1×**, **10×**, **60×**, **600×** and **3600×**. **Skip monitored wait** runs a time-lapse to the next milestone. Processes keep running as you walk to another bench.

## Carry a sample from CVD to Raman

1. Choose **Predict** at CVD. Sketch on the empty axes or choose a direction, then tell Fahim why.
2. Put on the virtual gloves. Pick up copper foil, click the boat socket, slide the boat into the tube, and secure the end cap and clamp.
3. Turn on the pump. Watch the pressure fall below 1 kPa, then use the regulators, valves and flow dials to admit carrier gas. Ramp to the setpoint. At 1,000 °C, heating takes about 40 simulated minutes, followed by the hydrogen anneal.
4. Set the growth timer and admit methane. Watch coverage accumulate. Close the gas valves, turn the setpoint down and open the furnace lid to cool faster. Vent, release the clamp, open the cap and slide the boat out.
5. Pick the foil up from the boat socket and carry it to Raman. Mount it, put on the virtual laser goggles, focus using the microscope display and close the enclosure. Set power and accumulations, acquire, then move the **2D/G markers** to the band maxima. Raman also has reference foil.
6. Use **Save run** after a measurement. The notebook stores controls, the sample ID, prediction and measured points. It can restore settings and export runs as JSON.

Air admitted early or through an unsealed cap can oxidise copper. Bare hands leave fingerprints, and skipping anneal or venting hot raises the defect signal. The Raman laser requires goggles, and too much power can damage the foil. Compare outcomes on the result sheet or the instrument display. Hover or use the arrow keys on the result plot to probe measured points.

## Protocol sign-off

Open the **Protocols** binder near the entrance or use the mode chip at a bench. **Learn** keeps the checklist and tutor. **Practice** gives you a recipe and records when you open the SOP. **Protocol** gives you the objective and assigned settings for a sign-off. You can restore hover labels during a sign-off. **Challenge** asks you to plan your own method and opens after you earn the relevant licence.

CVD and XRD have instrument sign-offs. Their licences unlock graphene growth and Raman verification, CVD gasket troubleshooting, XRD height troubleshooting, and identification of Vial X using diffraction and diffuse reflectance. During a run, use **Record** for measurements. On submission, write your claim and reasoning, select points on your charts, and answer the interpretation question. The debrief shows the pass/fail breakdown and replays flagged actions. Open **Previous attempts** to review or export attempts. Licences appear in the notebook, on the bench and on a connected bracelet with current firmware.

## Other stations

| Station | What to operate or compare |
| --- | --- |
| XRD | Choose a ZnO vial, press powder, slide the glass to level it, then mount the holder. Close both doors, set generator and scan controls, and open the shutter. Compare the (101) center and FWHM across two preparations. |
| ALD | Load silicon, close the lid, pump down and set the cycle, pulse and purge controls. Watch the valves and QCM thickness. Short purges add parasitic growth. |
| SEM | Load a disk, evacuate, focus and adjust stigmation. Click two endpoints per particle on the instrument screen. The model distribution appears after 20 measurements. |
| FTIR | Clean the ATR crystal, collect an empty-crystal background, mount the specimen and set clamp torque. Compare scan counts and humidity drift. |
| UV–Vis | Warm the lamp, scan a white reference, then mount a powder. Switch to the Tauc plot and drag the tangent to estimate the gap. |
| Solar and wind | Warm the PV lamp and slide the shade card. Watch the wind rotor spin up, vary blade pitch and compare power below and above rated speed. |
| Battery and thermal | Check cell polarity, set the load and watch voltage relax after cut-off. Fit the tank jacket and compare the top and bottom thermocouple readings. |

## Talk to Fahim

Click the 3D guide or its speech bubble. Fahim asks for a prediction, draws attention to observations, and asks you to reconcile differences after measurement. Ask for hints to work through the ladder. The built-in tutor gives a full explanation only after two reasoning attempts and an explicit **Tell me**. Type in the conversation or choose **Use microphone**. The speaker button controls spoken replies.

The built-in tutor works without a key. To enable Gemini, copy `.env.example` to `.env` beside `serve.py`, set `GEMINI_API_KEY` and choose a Gemini model with `generateContent` support using `GEMINI_MODEL`. Restart the server. Gemini receives recent turns and compact context about the prediction, inquiry stage and measurements. The API key stays in the Python process. If Gemini is unavailable, the built-in tutor answers.

Use **Bracelet → Connect USB** in a Web Serial browser. [Fahim Mirage Up](bracelet/MIRAGE_UP.md) focuses the live wrist image straight up. [Fahim Mirage](bracelet/MIRAGE.md) uses a folded optical path and a sliding lens to focus the live wrist display in the air. Press its wrist button to reveal Fahim or quiet the guide. The [Fahim Crest reflector prototype](bracelet/REFLECTOR.md) uses a printed flip-up panel to show the portrait, live bench, learning mode and last licence above the wrist. Lift the panel for the next Socratic question and fold it down to quiet Fahim. The original shuttle uses the same gestures by sliding out and home. The audio toggle in the lab controls instrument and ambient sounds independently of speech.

## Model and build files

- `mascot/Fahim-Guide.blend` contains the editable character and its rigid pivots. `mascot/build_guide.py` exports the tutoring, locomotion and proctor animations. `mascot/build_lab_props.py` generates bench props.
- `src/lab/` contains physical station models, interactions, sample handling, plotting, inquiry scripts and the protocol evaluator. `web/studio.js` handles navigation, chat and the notebook. `web/protocols.js` handles attempts, reports and debriefs.
- `bracelet/CAD/MirageUp/` contains the vertical-axis assembly, ray model and print plate. `bracelet/CAD/Mirage/` contains the aerial-image bracelet assembly, optical model, and portable 3MF. The shared `bracelet/firmware/ReflectorGuide` sketch also supports the [flip-up reflector](bracelet/REFLECTOR.md) in `bracelet/CAD/Reflector/`. The original shuttle CAD, `ShuttleGuide` firmware and Word guides are in their original locations.

The teaching models combine Scherrer, strain and instrument broadening for XRD, diffuse reflectance for UV–Vis and a seeded SEM particle field. The XRD zincite reflections use Cu Kα1 and COD-9004178. The server binds to loopback. The notebook and processed foil history are stored in the browser.

Use Node 22 or later to rebuild.

```sh
nvm use 22
npm install
npm run build
npm test
```
