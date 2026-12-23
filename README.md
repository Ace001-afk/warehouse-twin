# Warehouse digital twin

An interactive 3D warehouse that runs in the browser, on a computer or a phone. Everything is simulated; no real warehouse is connected.

- Follow parcels, robots, forklifts, drones and trucks
- Ask questions in plain words, rewind the shift, compare two plans
- Floor heatmaps, predictions with tested fixes, energy and service, and a shift report as PDF

Run it: `npm install`, `node build.mjs`, `node serve.mjs`, then open http://localhost:5180.
The simulation is in `src/sim.js`. Replace it with a live data feed to connect a real building.
