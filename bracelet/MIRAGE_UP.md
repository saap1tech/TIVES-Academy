# Fahim Mirage Up
## A vertical optical axis for the wrist display

![Blender renders of the upward-facing lens and two internal mirrors](Fahim_Mirage_Up_Preview.png)

Hold the wrist level and look down over the lens. The image forms vertically above the bracelet. In the nominal model, the display plane is parallel to the wrist and the optical axis is perpendicular to it. Press the wrist button to reveal Fahim, the active bench, learning mode and tutor status. The same button turns the display off and quiets the tutor.

![Vertical ray trace from the OLED through two internal mirrors and the lens](Fahim_Mirage_Up_Optics.png)

The OLED sends light up to the first mirror. Two parallel 45° mirrors fold it along the case and then up through the lens. The horizontal segment stays inside the printed shell. The nominal path is **18 mm up, 46 mm along the case, and 26 mm up to the lens**. With a 45 mm lens and a 6 mm spacer, those 90 mm of object distance put the **16.3 × 10.9 mm** image **90 mm above the lens** and about **138 mm above the chassis base**. These are design calculations for a thin lens. Use one eye or a camera on axis, about 250 mm above the predicted image. A 36.5 mm clear aperture gives an ideal full-image viewing window about 31 mm wide there. [Real-image optics from OpenStax](https://openstax.org/books/college-physics-2e/pages/25-6-image-formation-by-lenses)

### Parts

| Item | Stock dimensions or setup |
| --- | --- |
| PLA housing | Approximately 64 mm wide including strap loops and 92 mm long. Use matte black inside and lapis or turquoise for the shroud and lens rim. |
| Two flat mirrors | Each about **39 × 43 × 1 mm**. The cradle holds their planes parallel, with the coated faces facing the light path on opposite sides. First-surface mirrors are preferred to limit ghost images. |
| Positive donor lens | Stock cell assumes **40 mm outside diameter and 2.2 mm edge thickness**. The clear aperture is 36.5 mm. Measure the donor before printing. |
| Focus spacers | Print 3, 6 and 12 mm rings. Stack as needed for **0–21 mm** adjustment in 3 mm steps. Start with 6 mm for a measured 45 mm donor lens. |
| Hardware | Reuse the 128 × 64 SSD1306 OLED, ESP32-C3, 6 × 6 mm momentary switch, 20 mm strap and USB data cable. Add four M2.5 × 8 mm case screws and two M3 screws for the lens stack. M3 × 16 mm fits the nominal 6 mm stack. Choose a length that leaves about 3–5 mm of thread engagement for other stacks. |

The lens and electronics can come from the original [Mirage parts list](MIRAGE.md#parts-and-budget-in-algeria). This revision requires a second mirror. A pair of flat mirror offcuts is a low-cost option for the first indoor test. A front-surface pair reduces the ghosting introduced by reflections from the front of ordinary backed glass. The seller of a donor headset may omit the focal length. Measure yours before printing. [First-surface mirror reference](https://www.edmundoptics.com/f/first-surface-mirrors/12017/)

### Print, wire and verify

1. Measure the donor indoors with a distant illuminated target and a white card. Focus the image on the card and measure its distance from the lens as a focal-length estimate. A 45 mm result uses the stock 6 mm spacer. Select another stack with `python3 CAD/MirageUp/optics.py --focal-length 48 --spacers 12`. If the lens rim differs, edit `LENS_D` and `LENS_EDGE` in `build.py` and regenerate in a new or disposable Blender file.
2. Open `CAD/MirageUp/Fahim_Mirage_Up_plate.3mf` in Bambu Studio. The geometry is arranged on a 256 mm plate. The baseline A1 slice uses a 0.4 mm nozzle, 0.20 mm layers, four walls, 15% gyroid and auto tree supports. Check the underside of the shroud, mirror cheeks and lens retainer in Preview. Clean support and first-layer burrs before assembly.
3. Place the OLED at the marked rear position, with its active surface about 4 mm above the chassis base. Fit the cradle through the baffle slots and set each mirror on its diagonal rails with thin edge pads. The rear mirror turns light from the OLED toward the front of the bracelet. The front mirror sees that beam and turns it toward the roof aperture. Keep adhesive off the working faces. Check the two mirror angles with the shroud off.
4. Fit the shroud. Dry-stack the selected spacer, lens cell, lens, then retaining ring over the roof opening. Tighten the two M3 screws evenly, leaving the lens held gently by the rim rather than squeezing the optical surface. Fit the opaque slip-on cap and adjust its grip with thin tape if needed.
5. Reuse the [OLED and button wiring](REFLECTOR.md#wire-and-flash). At the off-wrist ESP32-C3 controller, jumper **GPIO5 and GPIO10 to GND** while power is disconnected. Flash `firmware/ReflectorGuide` with USB CDC enabled. The two jumpers select the variant that compensates for both axes of lens inversion and announces **Connected · Mirage Up ready** in desktop Chrome or Edge. With the lens toward the fingers, orient the OLED so its raw lettering would read upright from above with the fingers at the top. Check **FAHIM** on the calibration card.
6. Before wearing, hold the assembly level on a bench indoors. Put a small white card parallel to the lens and move it above the opening until FAHIM is sharp. Lift the card and view downward from above that plane. If the image doubles, inspect mirror alignment and compare first-surface parts. Confirm the live bench changes in the display and that the button closes the tutor. Keep the lens capped when stored and out of direct sunlight. [Lens and mirror fire-safety guidance](https://www.hwfire.org.uk/advice/safety-in-the-home/window-and-mirror-fire-safety/)

Blender verified the exported meshes and checked the two mirror seats and the captured lens. Bambu Studio sliced the PLA plate. The firmware compiled, and 41 project tests passed, including the new USB handshake. Image contrast, focus tolerance with real parts, and comfort still need a physical build.
