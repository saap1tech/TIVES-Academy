# Fahim Crest bracelet
## Flip-up reflector prototype · 26 November 2026

![Blender simulations of the open and folded bracelet](Fahim_Reflector_Preview.png)

Lift the blue crest tab to bring up Fahim’s portrait and the active lab bench. The hinge holds a clear sheet at about 45°. A white or ice-blue OLED below the sheet lights the portrait and labels against black. Fold the panel down to turn the OLED off and quiet Fahim. The printed graphite body, blue scarf-shaped pull tab and original portrait tie the physical object to the character in the lab. The textile strap adjusts to the wearer.

### How the bracelet fits the project

| Project area | What already works | What the reflector uses |
| --- | --- | --- |
| 3D room and instrument models | Eleven benches, direct manipulation, simulated measurements and a shared clock | The active bench code follows navigation. The browser retains the controls, charts and measurements. |
| Tutorial and voice | The browser and local tutor manage prediction, hints and speech. The Python process can broker Gemini when configured. | Opening requests the next question through the same gesture as the original shuttle. The OLED shows READY, LISTEN, THINK or TALK. Speech stays on the computer. |
| Protocols and notebook | Learn, Practice, Protocol and Challenge share one mode controller. Sign-offs grant browser-stored licences. | The OLED displays the live mode and latest licence. Opening respects silent proctoring during sign-off. |
| Shared character | The home and lab load the same 3D Fahim. The old OLED uses its 64 × 64 portrait. | The same portrait identifies the wrist display. Firmware lays it out with the live station and mode for the reflected image. |
| First bracelet | The original cuff used a captive magnetic shuttle, two reeds, a side-mounted OLED and an off-wrist controller. The floating effect was a separate tabletop demonstration. | The new display and hinge share a wrist module. One switch detects the fold. The ESP32-C3, OLED type, USB connection and optional off-wrist case can be reused with the new wiring. |

The reflected screen is approximately **22 × 11 mm**. It shows the parts of the platform that are readable at wrist scale. The browser handles bench interaction, charts and dialogue. Before connecting over USB, open **Bracelet** in the web app to see the current station and mode and try the focus gesture.

### Optics and mechanical fit

![Side-view ray diagram showing the OLED, 45-degree reflector and virtual image](Fahim_Reflector_Optics.png)

The optical effect is Pepper’s Ghost. Look from the thumb-tab end, just above deck level, with a dark background behind the panel. The near-horizontal sightline hides the OLED behind the printed baffle. The virtual image is approximately **19 mm above the deck**, using the nominal reflector surface. The apparent picture is flat and has a narrow useful viewing angle. Tilting the wrist too far clips the top or reveals the OLED. Dim indoor lighting gives the best chance of a clear image. [Science World’s optical explanation](https://www.scienceworld.ca/resource/peppers-ghost-hologram-illusion/)

A flat PET strip is a low-cost first reflector. Look for thin, stiff, transparent PET from smooth packaging or an overhead transparency sheet. Choose **0.35–0.55 mm** material for the stock seat. A curved bottle wall distorts the image. A thicker sheet can produce a visible double image and needs a deeper seat. For thicker material, measure and adjust the CAD before printing. [An Algerian supplier lists clear PMMA sheet and can serve as a source for a small offcut](https://www.ouedkniss.com/publicite-communication-plexiglass-el-eulma-setif-algerie-d40169386)

| Dimension | Nominal |
| --- | ---: |
| Printed body, including strap loops and hinge towers | 57.8 × 41 × 16.55 mm |
| Folded wrist module, excluding soft strap and screw heads | Approximately 58 × 44 × 17 mm |
| Reflector cut piece | 33.8 × 30.6 mm, 0.35–0.55 mm thick |
| Clear opening in the printed frame | 31.5 × 27.5 mm |
| Optical deck opening | 24.2 × 13.4 mm |
| OLED board used for CAD fit | 28 × 28 mm assumed |
| Strap slots | 3.1 × 21.6 mm for 20 mm hook-and-loop tape |
| Hinge and folded switch | Ø2.3 mm tower bores for M2 screws. 6.6 × 6.6 mm switch pocket. |

Two printed tails behind the hinge contact pads on the deck near 45°. Two front pads define the folded end. Tightening each hinge nut sets friction so the panel stays open or folded. The frame depresses a normally open tactile switch when folded, and releasing it wakes the screen. The switch changes state near the folded end, so lifting the panel slightly can wake the OLED before the image comes into view.

### Parts in Algeria

Listed electronics prices checked 26 November 2026. Counts and delivery charges can change.

| Part | Qty | DZD | Source and fit |
| --- | ---: | ---: | --- |
| ESP32-C3 Super Mini | 1 | 1,450 | [Power Lab](https://powerlab.dz/product/esp32-c3-super-mini/). Reuse the old controller if available. |
| 0.96-inch SSD1306 OLED, 128 × 64, four-wire I²C | 1 | 1,200 | [Digibox DG0028](https://digibox-dz.com/fr/products/DG0028/) specifies the driver. Choose white or monochrome blue. Measure board outline, glass position and connector before printing. [Power Lab alternative](https://powerlab.dz/product/afficheur-oled-0-096-i2c/) also lists 1,200 DZD. |
| Normally open 6 × 6 × 5 mm tactile switch | 1 | 10 | [DZ Automation](https://dzautomation.net/produit/bouton-poussoir-6x6x5mm/). Use two legs that change continuity when pressed. |
| PETG for three wrist parts | 1 set | 150–300 estimated | Includes a small allowance for supports and a retry. [Example of a locally listed PETG spool](https://evolutronics-dz.com/slypro-petg-3d-printer-filament-1-75mm-black-1kg-high-quality). |
| Strap, clear PET, screws, flexible wire, liner, tape and detachable connector | 1 set | 500–1,200 estimated | Reuse a 20 mm hook-and-loop strap and smooth clear scrap where available. Use two M2 × 12 screws with standard nuts for the hinge, and two low-profile M2 × 5 screws for the optical deck. Use M2 × 14 if thicker locking nuts require it. |

The listed electronics total **2,660 DZD**. Budget **about 3,300–4,200 DZD** for a DIY set before delivery, assuming access to a printer, soldering tools and a USB data cable. Buying a whole spool or paying a print service changes the total. If you already built the original bracelet, the OLED and ESP32 can be reused, and the switch is the only new electronic part.

The TFT and phone options make sense for a larger desk demonstration. A local 1.5-inch ST7789 TFT is listed at 900 DZD, but it needs a new tray, an SPI firmware variant and an indoor backlight-leak test. A borrowed phone with full-color Fahim on black can drive a larger 45° reflector for an audience. The wrist prototype uses the existing SSD1306 driver and its dark background. [Algerian ST7789 listing](https://esp32lab.com/boutique/ecran-tft-ips-1-5%E2%80%B3-240x240/)

### Print and assemble

1. Measure the OLED board and dry-test the screen with the ESP32 before printing. The assumed board pocket is sized by guides on the underside of the deck. Edit `PCB`, `WINDOW` and `WINDOW_Y` near the top of `CAD/Reflector/build.py` to match a different module. Run the script in a blank Blender file with a working copy of the source. Keep the glass aligned and off hard supports.
2. Open `CAD/Reflector/Fahim_Reflector_plate.3mf` in Bambu Studio or import the three individual STLs as millimetres. Use your printer and PETG profiles. A 0.4 mm nozzle, 0.16 mm layer height, four walls, four top and bottom layers, 18% gyroid infill and auto supports were used for the slice check. The deck prints with its underside down. Check Preview for supports under the underside and the hinge barrels. The 3MF contains positioned geometry. Choose the process and filament again when opening it.
3. Clear the support from the bores, dry-assemble the blue frame between the towers and check the full swing before tightening it. Clean bores by hand as needed. Fit the M2 screws from outside, with the nuts inside. Tighten only enough to hold the panel. Confirm that both tails reach their deck pads together and both hinge screws stay out of the sheet.
4. Cut the PET strip to **33.8 × 30.6 mm** with rounded corners. Seat it in the backside recess of the frame and tape only the perimeter. It should sit flush and flat. Handle it by the edges.
5. Thread a **20 mm** hook-and-loop strap through the side slots and cover the skin-facing side with a smooth removable liner. Fit the OLED to the deck with edge pads and flexible leads. Install the switch with the power disconnected. Set its height with thin tape so the folded frame actuates it just before the two bumpers stop travel. Check continuity open and folded to confirm both states, then secure the switch. Measure the plunger travel on your switch before adding a shim.
6. Place the ESP32-C3 in the existing off-wrist controller case, or use a small insulated project box. Route the five-wire harness through the off-centre rear outlet, anchor it at both ends and use a plug that can be disconnected easily. Choose the pinout before plugging either end into power. Do the powered checks on the bench before the first short supervised fit trial.

### Wire and flash

| ESP32-C3 Super Mini | Connection |
| --- | --- |
| 3V3 | OLED VCC. Use a module verified for 3.3 V and pull-ups tied to 3.3 V. |
| GND | OLED GND and one side of the tactile switch. |
| GPIO6 | OLED SDA. |
| GPIO7 | OLED SCL. |
| GPIO4 | Other side of the tactile switch. The firmware uses the internal pull-up. Folded reads LOW. |

Open `firmware/ReflectorGuide/ReflectorGuide.ino` in Arduino IDE. Select **ESP32C3 Dev Module**, enable **USB CDC On Boot**, select the board’s USB port and upload. The sketch compiled with Espressif’s ESP32 core 2.0.14 using the bundled Wire library. Close Serial Monitor before connecting from the browser. If the reflected label reads upside down, verify the screen orientation before changing `FLIP_X` and `FLIP_Y`. The stock configuration assumes a direct view from the tab end would show the uncorrected OLED upright. Check the direction using the asymmetric **FAHIM** text. [Espressif USB CDC guide](https://docs.espressif.com/projects/arduino-esp32/en/latest/tutorials/cdc_dfu_flash.html)

Launch Fahim, open **Bracelet → Connect USB** in desktop Chrome or Edge, and select the device. Look for **Connected · reflector ready**. USB runs at 115200 with a capability handshake. A successful connection sends voice state, latest licence, active bench and learning mode. The switch debounces locally. Power-up with the panel already open illuminates the portrait without asking a question. A disconnected board falls back to the LAB / LEARN / READY screen and clears the last licence after the link times out. [Web Serial API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API)

### Checks before calling it a wearable

| Check | Acceptance for the first build |
| --- | --- |
| Optics | View FAHIM and the whole portrait at 25–40 cm from the thumb-tab end in dim indoor light. Tilt gently and mark the useful angle. Compare flat film samples if text doubles or disappears. |
| Hinge and switch | Test 20 open–close cycles and an open-panel restart. Each opening after connection generates one focus gesture, and each fold generates one home gesture. Cycle the hinge 100 times before wearing and check the screws, printed tails and tape. |
| Platform | Move between two benches, change learning mode, verify a stored licence on reconnect and check that Protocol Mode stays quiet. Disconnect USB and confirm the standalone screen. |
| Wrist fit | Try the dry assembly first. Check that the hinge and strap clear the skin and sleeve, that the quick-release strap works, and that the harness can be unplugged without pulling on the OLED. Use computer USB with the controller off the wrist for this pilot. |

Blender exported three closed meshes and found clear travel between the folded and open stops. Bambu Studio 2.07 sliced the final portable 3MF on an A1 mini at 0.16 mm in about 1 hour 50 minutes of estimated print time. The firmware compiled and browser tests exercised both serial revisions. Optical contrast, switch travel after printing, actual wrist fit and long-term hinge wear still require a physical build.
