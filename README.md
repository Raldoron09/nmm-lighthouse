# NMM Lighthouse

![NMM Lighthouse: a gold figure with a sword and shield, next to the five zones from deep shadow to white spot](docs/images/social-preview-own-model.png)

A free tool that shows where to paint **non-metallic metal (NMM)** highlights on your miniatures.
Load a 3D model, move the light, and follow the steps with your own paints.

It runs only on your computer. Your models are never uploaded, and there is no tracking.

## What it does

- Shows five flat zones, from deep shadow to white spot, based on how metal reflects light
- Can reflect a blue sky and brown earth in the metal
- Loads your own STL files (up to 250 MB and 5 million triangles)
- Loads up to 30 files together as one kit. You can hide, colour, move and turn each part
- Mixes metals, leather, cloth and gems on one model, and lets you name the parts
- Adds edge highlights in three stages, recess shading and coloured glows (OSL)
- Adds scratches, chipped paint and rust
- Compares different light positions, so you can choose the best one
- Guides you step by step, on screen or on paper, for the front and the back
- Puts a photo of your own model next to the guide
- Includes a paint rack with over 2,400 Warhammer, Vallejo and AK 3rd Gen paints
- Suggests mixes from the paints you own, shown on a wet palette
- Saves projects and pictures
- Has a simple mode that hides the advanced tools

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
