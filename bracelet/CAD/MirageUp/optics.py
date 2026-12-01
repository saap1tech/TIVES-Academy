"""Ideal thin-lens model for the vertical Fahim Mirage. Dimensions are in mm."""
import argparse
import json
from math import hypot, sqrt

OLED_Z, MIRROR_Z = 4, 22
MIRROR_Y = (-23, 23)
MIRROR_WIDTH, MIRROR_LENGTH = 39, 43
SPACERS = (3, 6, 12)
BASE_LENS_Z, ROOF_Z = 42, 40
CLEAR_APERTURE, BAFFLE_APERTURE = 36.5, 38.5
UNFOLDED_OLED = OLED_Z - (MIRROR_Y[1] - MIRROR_Y[0])
HUD_WIDTH, HUD_HEIGHT = 21.75 * 96 / 128, 10.9


def evaluate(f=45, spacers=6, eye_distance=250, aperture=CLEAR_APERTURE):
    if spacers not in range(0, 22, 3):
        raise ValueError('Use a spacer stack from 0 to 21 mm, in 3 mm steps')
    lens_z = BASE_LENS_Z + spacers
    s = lens_z - UNFOLDED_OLED
    if not 0 < f < s or not 0 < aperture <= CLEAR_APERTURE or eye_distance <= 0:
        raise ValueError('Require 0 < f < s, a valid clear aperture, and positive viewing distance')
    v = f * s / (s - f)
    m = v / s
    field = [(HUD_WIDTH*m*x/2, HUD_HEIGHT*m*y/2)
             for x in (-1, -.5, 0, .5, 1) for y in (-1, -.5, 0, .5, 1)]

    def ray(x, y, ex, ey):
        lx, ly = [(1+v/eye_distance)*p - v/eye_distance*e for p,e in [(x,ex),(y,ey)]]
        if hypot(lx, ly) > aperture/2:
            return False
        sx, sy = -x/m, -y/m
        dx, dy = lx-sx, ly-sy

        def point(t):
            return sx+dx*t, sy+dy*t

        for z in (MIRROR_Z - 23, ROOF_Z):
            if hypot(*point((z-UNFOLDED_OLED)/s)) > BAFFLE_APERTURE/2:
                return False
        for z in (MIRROR_Z-46, MIRROR_Z):
            t = (z - UNFOLDED_OLED + sy)/(s-dy)
            mx, my = point(t)
            if not 0 < t < 1 or abs(mx) > MIRROR_WIDTH/2 or abs(my)*sqrt(2) > MIRROR_LENGTH/2:
                return False
        return True

    def full(ex,ey):
        return all(ray(x,y,ex,ey) for x,y in field)

    def limit(dx,dy):
        lo,hi=0.,80.
        for _ in range(20):
            mid=(lo+hi)/2
            if full(mid*dx,mid*dy):
                lo=mid
            else:
                hi=mid
        return lo

    return {
        'focal_length_mm': f, 'spacer_stack_mm': spacers, 'object_path_mm': s,
        'image_above_lens_mm': round(v,1), 'image_above_chassis_base_mm': round(lens_z+v,1),
        'image_width_mm': round(HUD_WIDTH*m,1), 'image_depth_mm': round(HUD_HEIGHT*m,1),
        'eye_above_image_mm': eye_distance, 'full_frame_centered': full(0,0),
        'eye_window_width_mm': round(limit(-1,0)+limit(1,0),1),
        'eye_window_depth_mm': round(limit(0,-1)+limit(0,1),1),
    }


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--focal-length',type=float,default=45)
    p.add_argument('--spacers',type=int,default=6)
    p.add_argument('--eye-distance',type=float,default=250)
    p.add_argument('--aperture',type=float,default=CLEAR_APERTURE)
    a=p.parse_args()
    print(json.dumps(evaluate(a.focal_length,a.spacers,a.eye_distance,a.aperture),indent=2))
