# CalFov

Pick a camera and lens for a required field of view (FOV) and working distance (WD), with a 3D preview. Runs in the browser on desktop and mobile.

**Live:** https://hanklajo.github.io/CalFov/

The app's interface is in Thai.

## How to use

1. Enter the area you need to see (width × height, mm).
2. Enter the range of working distance you can mount at (mm). Use the same value twice if it is fixed.
3. Choose a camera, or let the app choose one.
4. Optionally enter the smallest feature you need to see (mm).

The app recommends a camera and lens pair and shows WD, actual FOV, mm/px, angle of view, depth of field and a 3D model. Camera and lens lists are editable at the bottom of the page and can be imported or exported as CSV.

## Formulas

The calculations use the **thin lens model** (see [core.js](core.js)).

### Symbols

| Symbol | Meaning | Unit |
|---|---|---|
| $N_w, N_h$ | Sensor resolution | px |
| $p$ | Pixel size | µm |
| $S_w, S_h, S_d$ | Sensor width, height, diagonal | mm |
| $f$ | Lens focal length | mm |
| $WD$ | Working distance, lens to object | mm |
| $m$ | Magnification (PMAG) | – |
| $v$ | Image distance | mm |
| $N$ | f-number | – |

### 1. Sensor size

$$S_w = \frac{N_w \cdot p}{1000} \qquad S_h = \frac{N_h \cdot p}{1000} \qquad S_d = \sqrt{S_w^2 + S_h^2}$$

If you type the sensor size instead, the resolution is derived as $\mathrm{round}(1000 \cdot S / p)$ pixels.

### 2. Required magnification

With a margin of $k$ percent:

$$FOV_{need} = FOV \cdot \left(1 + \frac{k}{100}\right)$$

$$m_{req} = \min\left(\frac{S_w}{FOV_{need,w}},\ \frac{S_h}{FOV_{need,h}}\right)$$

Taking the smaller value guarantees that both axes are covered.

### 3. Focal length and working distance

Ideal focal length for a given WD:

$$f = \frac{WD \cdot m_{req}}{1 + m_{req}}$$

WD at which a given lens covers the required FOV exactly:

$$WD_{exact} = f \left(1 + \frac{1}{m_{req}}\right)$$

The app uses $WD_{exact}$, limited to your WD range and, where possible, to no less than the lens's minimum object distance (MOD).

### 4. Actual magnification and FOV

$$m = \frac{f}{WD - f} \qquad FOV_w = \frac{S_w}{m} \qquad FOV_h = \frac{S_h}{m}$$

### 5. Spatial resolution

$$\text{mm/px} = \frac{p / 1000}{m}$$

For a smallest feature of size $d$, the app requires at least 3 pixels on it:

$$\text{mm/px} \le \frac{d}{3}$$

### 6. Angle of view

At the working distance, with image distance $v = f(1 + m)$:

$$AOV = 2 \arctan\left(\frac{S}{2v}\right)$$

At infinity focus:

$$AOV_{\infty} = 2 \arctan\left(\frac{S}{2f}\right)$$

$S$ is the sensor width, height or diagonal for the horizontal, vertical or diagonal angle.

### 7. Depth of field (approximate)

With circle of confusion $c = n_{px} \cdot p / 1000$ (default $n_{px} = 2$):

$$DOF \approx \frac{2 N c \,(1 + m)}{m^2}$$

### 8. Diffraction (Airy disk)

With wavelength $\lambda$ in µm (default 0.55):

$$d_{Airy} = 2.44 \cdot \lambda \cdot N (1 + m) \quad [\text{µm}]$$

The app warns when $d_{Airy} > 3p$.

### 9. Motion blur

For object speed $s$ (mm/s) and exposure time $t$ (µs):

$$\text{blur (px)} = \frac{s \cdot t \cdot 10^{-6}}{\text{mm/px}} \qquad t_{max}\,(\text{µs}) = \frac{\text{mm/px}}{s} \cdot 10^6$$

$t_{max}$ is the longest exposure that keeps blur within 1 px.

### 10. Extension tube

If WD is shorter than the lens's MOD, the estimated tube length is:

$$ext = f \cdot m - \frac{f^2}{MOD - f}$$

### Selection rules

A pair passes when all of these hold:

- The FOV covers the required area.
- The lens image circle is at least the sensor diagonal (0.05 mm tolerance).
- mm/px meets the requirement, if one is set.
- WD is inside your range.

Pairs are ranked in this order: passing, then needs an extension tube, then failing (fewest problems first). Within each group, the pair with the least excess FOV comes first, then the camera with the fewest megapixels. The top result is the closest fit, not necessarily the sharpest.

## Worked example

Camera 2448 × 2048 px at 3.45 µm, 25 mm lens, required FOV 100 × 80 mm, WD range 250–350 mm, f/4:

| Result | Value |
|---|---|
| Sensor | 8.446 × 7.066 mm |
| $m_{req}$ | 0.08446 |
| WD | 321.0 mm |
| FOV | 100.0 × 83.7 mm |
| Resolution | 0.041 mm/px |
| Angle of view (H / V) | 17.7° / 14.8° |
| DOF | 8.39 mm |
| Airy disk | 5.8 µm |

## Limitations

- WD is measured to the lens principal plane. The distance from the front of a real lens can differ.
- Lens distortion is not modelled.
- The camera and lens values included are examples. Check the datasheet and test before buying.

## Files

| File | Purpose |
|---|---|
| `index.html`, `style.css`, `app.js` | User interface |
| `core.js` | Optics calculations |
| `view3d.js` | 3D preview (canvas, no libraries) |
| `test.js` | Formula tests: `node test.js` |
| `cameras.csv`, `lenses.csv`, `catalog.xlsx` | Example catalog |

To run locally, open `index.html` in a browser.
