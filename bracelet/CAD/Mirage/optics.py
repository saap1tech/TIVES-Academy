"""Thin-lens and finite-aperture model for Fahim Mirage. All lengths in mm."""
import argparse
import json
from math import atan, degrees, hypot, sqrt

OLED_WIDTH, OLED_HEIGHT = 21.75, 10.9
HUD_PIXELS = 96
MIRROR_Y, AXIS_Z, OLED_Z = -29.0, 25.0, 4.0
MIRROR_WIDTH, MIRROR_LENGTH = 39.0, 43.0
SLEEVE_LENGTH, FRONT_Y, BAFFLE_Y = 37.0, 29.0, -10.0
CLEAR_DIAMETER, BAFFLE_DIAMETER = 36.5, 38.5
OPTICAL_OFFSET = AXIS_Z - OLED_Z - MIRROR_Y


def image_distance(focal_length, object_distance):
    if not 0 < focal_length < object_distance:
        raise ValueError('Real aerial focus requires object distance greater than focal length')
    return focal_length * object_distance / (object_distance - focal_length)


def ray_passes(x, z, eye_x, eye_z, s, v, distance, diameter):
    """Trace image -> exit pupil -> folded object for one field point."""
    lens_y = s - OPTICAL_OFFSET
    lens_x = (1 + v / distance) * x - v / distance * eye_x
    lens_z = (1 + v / distance) * z - v / distance * eye_z
    if hypot(lens_x, lens_z) > diameter / 2:
        return False
    # Unfolded source coordinates before the 45-degree mirror.
    source_x, source_z = -x * s / v, -z * s / v
    virtual_y = lens_y - s

    def point(t):
        return source_x + t * (lens_x - source_x), source_z + t * (lens_z - source_z)

    for stop in (BAFFLE_Y, lens_y - SLEEVE_LENGTH + 1):
        p = point((stop - virtual_y) / s)
        if hypot(*p) > BAFFLE_DIAMETER / 2:
            return False

    # Mirror plane y - (z - axis_z) = mirror_y.
    t = (MIRROR_Y + source_z - virtual_y) / (s - lens_z + source_z)
    mx, mz = point(t)
    return 0 < t < 1 and abs(mx) <= MIRROR_WIDTH / 2 and abs(mz) * sqrt(2) <= MIRROR_LENGTH / 2


def evaluate(focal_length=45, s=90, eye_distance=250, diameter=CLEAR_DIAMETER):
    if not 80 <= s <= 105:
        raise ValueError('The stock sleeve covers object distances from 80 to 105 mm')
    if not 0 < diameter <= CLEAR_DIAMETER or eye_distance <= 0:
        raise ValueError('Enter a positive usable aperture and eye distance within the stock geometry')
    v = image_distance(focal_length, s)
    mag = v / s
    half_x = OLED_WIDTH * (HUD_PIXELS / 128) * mag / 2
    half_z = OLED_HEIGHT * mag / 2
    # Sample the perimeter and centre. The model uses an ideal thin lens and point pupil.
    field = [(half_x * x, half_z * z) for x in (-1, -0.5, 0, 0.5, 1) for z in (-1, -0.5, 0, 0.5, 1)]
    def full(eye_x, eye_z):
        return all(ray_passes(x, z, eye_x, eye_z, s, v, eye_distance, diameter) for x, z in field)
    lateral = max((x / 10 for x in range(601) if full(x / 10, 0)), default=0)
    high = max((z / 10 for z in range(601) if full(0, z / 10)), default=0)
    low = max((z / 10 for z in range(601) if full(0, -z / 10)), default=0)
    return {
        'focal_length_mm': focal_length,
        'object_path_mm': s,
        'lens_datum_y_mm': s - OPTICAL_OFFSET,
        'image_from_lens_mm': round(v, 1),
        'image_width_mm': round(2 * half_x, 1),
        'image_height_mm': round(2 * half_z, 1),
        'eye_from_image_mm': eye_distance,
        'full_frame_centered': full(0, 0),
        'horizontal_eye_window_mm': round(2 * lateral, 1),
        'vertical_eye_window_mm': round(high + low, 1),
        'horizontal_half_angle_deg': round(degrees(atan(lateral / (eye_distance + v))), 1),
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--focal-length', type=float, default=45)
    parser.add_argument('--object-distance', type=float, default=90)
    parser.add_argument('--eye-distance', type=float, default=250)
    parser.add_argument('--aperture', type=float, default=CLEAR_DIAMETER)
    args = parser.parse_args()
    print(json.dumps(evaluate(args.focal_length, args.object_distance, args.eye_distance, args.aperture), indent=2))
