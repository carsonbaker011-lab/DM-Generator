# Skyglide

A relaxed 3D flying game for the browser. The game runs on a monitor; an Android phone (or iPhone) is the controller. Pick Cherry Blossom Forest, Remote Island or Night City and steer a vintage biplane by tilting the phone.

## Play
1. Open the site on the computer.
2. Scan the QR code with the phone, tap **Start steering**, hold it sideways like a wheel.
3. Pick a place. Turn the phone to turn, tip its top edge toward you to climb. **Recenter** makes your current hold the new "level".

No phone handy: arrow keys or WASD. `Esc` returns to the menu.

## Run locally
```
npm install
npm run dev      # http://localhost:5173
npm test         # checks the tilt maths
```
Phone browsers only share tilt on https pages, so use the deployed site to play with a phone.

## How it is made
- `blender/` builds every asset with Blender's Python module (`pip install bpy scipy pillow`): trees grown by space colonization, temples from a shape grammar, textures, baked ambient occlusion, tree impostors, skies (Cycles) and the three maps. `compress.sh` shrinks the models. Set `SKY_TMP` to a scratch folder first.
- `src/world.js` terrain, vegetation, buildings, petals, koi; `src/city.js` the night city; `src/post.js` water (refraction, caustics, reflections), fog, light shafts, bloom, grade; `src/flight.js` handling and camera.
- `src/net.js` the phone link: a direct WebRTC channel (set up through the free public PeerJS broker) and a WebSocket relay (`api/ws.js`) as fallback. Only tilt numbers and the room code are sent.

Sounds were generated with ElevenLabs. Hosted on Vercel; the project's root directory is `skyglide`.
