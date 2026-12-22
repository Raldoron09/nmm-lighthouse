# NMM Lighthouse

![NMM Lighthouse: gold armour with a winged skull on the chest, next to the five zones from deep shadow to white spot](docs/images/social-preview.png)

A free tool that shows where to paint **non-metallic metal (NMM)** highlights on your miniatures.
Load a 3D model, move the light, and follow the steps with your own paints.

It runs only on your computer. Your models are never uploaded, and there is no tracking.

**[Features](#features)** · **[Install on Windows](#start-it-on-windows)** · **[Mac or Linux](#start-it-on-mac-or-linux)** · **[First steps](#first-steps)** · **[Help](#if-something-goes-wrong)**

## Features

### See the five zones on your own model

![The app with a steel armour model. The tools are on the left and the painting steps are along the top.](docs/images/main-view.png)

Drop in an STL file and the app splits it into five flat zones: deep shadow, shadow, midtone, highlight and white spot.
The zones follow how metal reflects light, not only simple light and shade. Turn the model, move the light, and the zones update straight away.

Files can be up to 250 MB and 5 million triangles.

### Choose a palette

![The Colours tab with the gold palette chosen, and the same model shown in gold](docs/images/palettes.png)

Pick a ready-made metal, leather, cloth or gem palette, or make your own.
Sliders change the size of each zone, and tick boxes show how one zone blends into the next.

### Follow the painting guide

![Step 6 of the guide. It shows the blended armour, the paint mixes to use and three short tips.](docs/images/guide.png)

The guide tells you what to paint next, which colours or mixes to use, and how to do it. Tick off each step as you go.
This is how one model builds up:

| 1. Midtone base | 2. Shadow | 3. Deep shadow | 4. Highlight |
|:---:|:---:|:---:|:---:|
| ![Step 1: midtone base, shown on gold armour](docs/images/step-1.png) | ![Step 2: shadow, shown on gold armour](docs/images/step-2.png) | ![Step 3: deep shadow, shown on gold armour](docs/images/step-3.png) | ![Step 4: highlight, shown on gold armour](docs/images/step-4.png) |

| 5. White spot | 6. Blend the darks | 7. Blend the lights | 8. Edge highlights |
|:---:|:---:|:---:|:---:|
| ![Step 5: white spot, shown on gold armour](docs/images/step-5.png) | ![Step 6: blend the darks, shown on gold armour](docs/images/step-6.png) | ![Step 7: blend the lights, shown on gold armour](docs/images/step-7.png) | ![Step 8: edge highlights, shown on gold armour](docs/images/step-8.png) |

You can also print the guide, with pictures of the front and the back.

### Use different materials on one model

![Red armour with parts of the chest wings painted gold](docs/images/materials.png)

Click a part, fill an area up to its sharp edges, or use a brush. You can also name the parts, and the guide then takes you through them one by one.

### Add a coloured glow

![An ice blue glow lighting one side of gold armour](docs/images/glow.png)

Place a glowing light (OSL) near the model to see which surfaces it reaches. Choose its colour, reach and height, and let the model cast shadows.
You can use more than one glow.

### Load a whole kit

![Seven parts of a kit laid out side by side in red, with a list of the parts on the left](docs/images/kit.png)

Load up to 30 STL files together. Hide, colour, move or turn each part, or spread them all out to see every piece.

### Plan your colours in the paint rack

![The paint rack with rows of red paint bottles, and a colour scheme on the right](docs/images/paint-rack.png)

Search over 2,400 Warhammer, Vallejo and AK 3rd Gen paints by name, code, brand or colour.
Drag bottles into a colour scheme, then see it on your model.

### Mix on a wet palette

![The wet palette with a puddle for each gold colour, the mixing ratios between them, and mixing steps below](docs/images/wet-palette.png)

See every colour you need as a puddle, with the mixing ratio below it. Add the paints you own and the app suggests mixes from them.

### Bring it all together

![A full armoured figure in red, steel and gold with a green eye lens, holding a chainsaw sword. A blue glow lights one side.](docs/images/all-together.png)

Move the parts of a kit into place, then combine everything on one model. This one mixes several metals and a gem,
with recess shading, edge highlights in three stages, light weathering and an ice blue glow.
The painting guide adds a step for each part of the work, so this model has 21.

### More tools

- **Sky and earth:** reflect a blue sky and brown ground in the metal
- **Edge highlights:** paint them as one line, or in three stages
- **Recess shading:** dark lines in the gaps between parts
- **Weathering:** scratches, chipped paint and rust
- **Compare lights:** see four light positions side by side
- **Compare photo:** put a photo of your own model next to the guide
- **Black and white view:** check that your contrast is strong enough
- **Lock light:** keep the highlights in place while you turn the model
- **Simple mode:** hide the advanced tools while you learn
- **Save:** keep your work as a project, or save a picture

## Start it on Windows

1. Install [Node.js](https://nodejs.org) (the LTS version).
2. On this page, click **Code**, then **Download ZIP**.
3. Right-click the ZIP file and choose **Extract All**.
4. Open the new folder and double-click **Start NMM Lighthouse.bat**.

The first start needs the internet to download two free packages. After that it works offline.
Your browser opens the app by itself. Keep the black window open while you use it, and close it when you are done.

Windows may warn you about a file from the internet. You can open the `.bat` file in Notepad first to see what it does.

## Start it on Mac or Linux

Install Node.js, open a terminal in the folder, then run:

```
npm ci
npm run dev
```

Open http://127.0.0.1:5173 in your browser.

## First steps

1. Drag an STL file onto the page, or click **Try the practice model** in the **Model** tab.
2. Pick a palette in the **Colours** tab and move the light in the **Light** tab.
3. Add your paints in the **Paint rack**.
4. Click **Painting guide**.

One original practice model is included. To make a few more, run `npm run make-models` and
`npm run make-gear`. They appear in the `models` folder.

## If something goes wrong

- **"Port 5173 is already in use":** the app may already be running. Open http://127.0.0.1:5173. If that shows
  something else, close the other program or restart your computer.
- **PowerShell blocks npm:** type `npm.cmd` instead of `npm`.
- **Nothing shows in 3D:** use an up-to-date browser with hardware acceleration switched on.

## Good to know

Paint colours and mixes are estimates based on screen colours. Test them on a palette first.

This is an unofficial fan project. It is not connected to or approved by Games Workshop, Vallejo or
AK Interactive. Paint names and brands belong to their owners.
The sources and licences of the paint data are in
[paintRanges-LICENSE.txt](src/data/paintRanges-LICENSE.txt).

The code is free to use, change and share under the [MIT License](LICENSE).
