# Fahim Mirage
## An aerial-image bracelet for an indoor demonstration

![Blender renders of the assembled bracelet and the folded optics](Fahim_Mirage_Preview.png)

The wrist button gives the reveal. The hidden OLED lights Fahim’s face, active bench, learning mode, voice state, and latest licence. A mirror inside the PLA case bends the light by 90°. A converging lens brings it to focus in air ahead of the bracelet. Pressing the button again blanks the display and quiets Fahim. The lens rim, the scarf folds on the cap and shroud, and the portrait carry Fahim’s identity across the object and the platform.

### What the printed geometry does

![A side section with rays from the OLED via a 45-degree mirror and lens to a real image](Fahim_Mirage_Optics.png)

- **Folds the path.** The mirror cradle sets the 45° angle. The nominal ray travels 21 mm up from the OLED and 69 mm forward to the lens. The screen lies flat near the strap, and the light exits along the hand. [OpenStax on real images](https://openstax.org/books/college-physics-2e/pages/25-6-image-formation-by-lenses)
- **Adjusts the focus.** Markings on the lens sleeve set an 80–105 mm optical path. A clamp holds the sleeve after a lens swap or a focus adjustment. The black baffles restrict stray light in the chamber. The removable opaque cap covers the lens for storage.
- **Forms a testable image.** With a nominal 45 mm lens and a 90 mm object path, the model puts a 16.3 × 10.9 mm image 90 mm beyond the lens, approximately 25 mm above the base plane when the bracelet is level. A paper card at that point catches the image during setup. For the reveal, remove the card and view the image from farther along the beam. [Cal State Fullerton’s real-image viewing exercise](https://physics.fullerton.edu/_resources/pdfs/lecture-demo-manuals/optics/Human-Eye-Model-Manual-OS-8477A.pdf)
- **Fits one viewer.** With a 36.5 mm clear aperture and the eye 250 mm beyond the image, the ideal model gives a total horizontal window of about 31 mm for the full HUD. A 31.5 mm aperture reduces that to about 15 mm. Centre one eye or a camera on the lens and demonstrate indoors. Aberration, glare and the actual lens may narrow the usable window. The module measures about **100 × 64 × 51 mm** at the nominal setting, excluding strap and fasteners.

The stock CAD assumes a **40 mm round lens with a 2.2 mm edge**, a 39 × 43 mm flat mirror about 1 mm thick, and the existing 28 mm square OLED board envelope. Check the donor lens before printing. The firmware narrows the projected content to the centre of the OLED to keep the station label and mascot within the optical aperture.

### Parts and budget in Algeria

Prices checked 26 November 2026. Separate listings and allowances are shown below.

| Part | DZD | Source or assumption |
| --- | ---: | --- |
| ESP32-C3 Super Mini | 1,450 listed | [Power Lab](https://powerlab.dz/product/esp32-c3-super-mini/) |
| White 0.96-inch SSD1306 I²C OLED, 128 × 64 | 1,200 listed | [Digibox DG0028](https://digibox-dz.com/fr/products/DG0028/) |
| Normally open 6 × 6 × 5 mm button | 10 listed | [DZ Automation](https://dzautomation.net/produit/bouton-poussoir-6x6x5mm/) |
| Salvaged positive lens | 0 from an existing headset, or 2,000 for a listed donor | [VR Box 2.0 listing](https://my-store-dz.dzstore.org/products/%D9%86%D8%B6%D8%A7%D8%B1%D8%A7%D8%AA-%D8%A7%D9%84%D9%88%D8%A7%D9%82%D8%B9-%D8%A7%D9%84%D8%A7%D9%81%D8%AA%D8%B1%D8%A7%D8%B6%D9%8A-cmrghjury02on01nobelzjgmf?buy=1). The listing gives no focal length. Verify both diameter and focus before committing to the print. |
| Mirror offcut or salvaged optical mirror | 200–500 allowance | Try a small flat mirror offcut for the bench trial. A front-surface mirror of the required size reduces double images. Its local price and stock remain unverified. [Edmund Optics mirror reference](https://www.edmundoptics.com/f/first-surface-mirrors/12017/) |
| PLA used for the parts, supports and a fit retry | 350–600 allowance | Use matte black PLA inside the optical path, with blue or turquoise outside. [Algerian PLA listing](https://evolutronics-dz.com/slypro-pla-3d-printer-filament-1-75mm-black-1kg-high-quality) |
| Strap, fasteners, wire, insulating pads and tape | 350–700 allowance | A 20 mm hook-and-loop strap, four M2.5 × 8 mm case screws and a light-touch M3 × 8 mm focus screw fit the stock case. |

**Budget about 5,600–6,500 DZD** with a purchased 2,000 DZD donor headset, existing tools and a USB cable. Allow for delivery. If the ESP32 and OLED are already available, the same estimate drops to **about 2,900–3,800 DZD**. A suitable lens from a discarded headset removes the donor cost. A phone-VR donor is a source to try. The stock print suits an approximately 40 mm rim, and the usable focus range is based on measured focal length.

### Prove the optics before printing the housing

1. Use a distant bright indoor target, such as a lamp or an illuminated sign several metres away. Move white paper behind the lens until the target is sharp and estimate the focal length from the lens-to-paper distance. Check whether the measured value is roughly **40–52 mm** for the stock 80–105 mm path at close to 1×.
2. If possible, show a white **FAHIM** graphic on black on the powered OLED or a borrowed phone. Fold the path with a flat mirror at 45° and set the total lens-to-source distance to twice the measured focal length. Use a paper card to find the image. Use the physical OLED to judge brightness before spending time on the final print.
3. Measure the lens rim thickness and maximum outside diameter, including tabs. Edit `LENS_D`, `LENS_EDGE`, and `CLEAR_D` in `CAD/Mirage/build.py` if needed. Stay within about 34–42 mm diameter and choose an aperture that leaves support for the rim. Use the same clear aperture in the prediction tool. For example, `python3 CAD/Mirage/optics.py --focal-length 45 --object-distance 90 --aperture 31.5` calculates the smaller viewing window.
4. Keep the lens covered when stored and use the projector away from direct sunlight. A converging lens can focus sunlight into the case. [Hereford and Worcester Fire and Rescue Service](https://www.hwfire.org.uk/advice/safety-in-the-home/window-and-mirror-fire-safety/)

### Print, assemble and connect

1. Import `CAD/Mirage/Fahim_Mirage_plate.3mf` into Bambu Studio. The six-part plate contains positioned models. For the reference A1 mini slice, use a 0.4 mm nozzle, 0.20 mm layers, four walls, 15% gyroid infill and auto tree supports. The shroud prints roof-side down and the focus sleeve prints on its rear edge. Remove support and check both sliding surfaces. The three scarf ridges can be painted turquoise from the outside.
2. Fit the OLED glass at approximately 4 mm from the bottom of the case. With the device viewed from the lens end, the uncorrected OLED should appear upright when you look down at it. Lay the mirror against the two diagonal rails with the reflective face aimed into the OLED-to-lens path. Hold it with thin compliant tabs around the rim, then fit the shroud.
3. Insert the lens from the front and seat the retainer against thin edge pads. Keep the lens centre and the retaining pads free of adhesive. Slide until the end of the shroud meets the numbered position on the printed witness marks. The first mark near the lens is 80 mm. Each successive mark toward the back adds 5 mm. Tighten the M3 screw just enough to hold position.
4. Reuse the [Reflector wiring](REFLECTOR.md#wire-and-flash) for the OLED and the momentary button on GPIO4. Add a short jumper from **GPIO5 to GND** at the off-wrist controller before powering up. The same `firmware/ReflectorGuide` sketch detects Mirage at boot, corrects the image orientation and uses press-to-toggle. With the button released, flash the board with USB CDC on boot enabled.
5. Open **Bracelet → Connect USB** in the lab and look for **Connected · Mirage ready**. Press to bring up the portrait and ask for the next permitted question. Press again to quiet Fahim. Check the asymmetric FAHIM lettering on the paper card before changing firmware orientation. Confirm live updates at two benches and a silent sign-off in Protocol Mode.
6. Use the cap whenever the optical assembly is stored. Before fitting it to a wrist, check the textile strap release, smooth the printed edges and strain-relieve the detachable harness. Do the powered demo on a bench first, with the controller off the wrist.

### Verification

Blender exported six manifold parts and the model’s 25 mm focus slide cleared the stationary parts at seven positions. The 3MF sliced on a Bambu A1 mini without a plate warning. The ESP32-C3 firmware compiled and the project’s 40 tests passed, including the original shuttle, flip-up reflector and Mirage USB handshakes. The optical distances and viewing window are model predictions. A physical build is still needed to measure image contrast, lens aberration, alignment tolerance, and wrist comfort.
