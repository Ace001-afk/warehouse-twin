# Warehouse digital twin

An interactive 3D warehouse that runs in the browser, on a computer or a phone. Everything is simulated; no real warehouse is connected.

- Follow parcels, robots, forklifts, drones and trucks
- Ask questions in plain words, rewind the shift, compare two plans
- Live incidents: fallen boxes, a broken-down vehicle or a jammed belt. Traffic goes another way and a worker puts it right
- Eighteen staff load trucks, unload, pick and check labels in step with the real parcels, and two more fix incidents
- A best plan finder: set a goal, such as 98% on time at the lowest energy, and it searches 280 mixes of robots, forklifts and belt speed
- Safety view: near misses between vehicles and people, as a floor heat map with the riskiest spots, and a before and after of slowing vehicles near people
- Team planner: set loaders, pickers, checkers and wages, and find the cheapest team that still loads on time
- Smarter storage: fast sellers in far aisles, the swaps that save the most driving, and a test of the result
- Breakdown forecast: which machine is likely to fail next, and planned service compared with waiting for a failure
- Carbon: CO₂ per parcel and per shift, from the energy used
- Your own data: run the warehouse on an Excel or CSV list of parcels and truck departures, in the browser only
- Cost in money: what the shift costs per hour and per parcel with your own prices, also in the plan comparison, the plan finder and the shift report
- An autopilot that tests each response in simulated futures, asks first or acts alone, and checks its own results
- Floor heatmaps, predictions with tested fixes, energy and service, and a shift report as PDF

Run it: `npm install`, `node build.mjs`, `node serve.mjs`, then open http://localhost:5180.
The simulation is in `src/sim.js`. Replace it with a live data feed to connect a real building.

Tests: `node simtest.mjs 7`, `node parceltest.mjs 7 15`, `node collisiontest.mjs 7 20`, `node incidenttest.mjs 7 14`, `node findertest.mjs 0 near`, `node importtest.mjs`, `node safetytest.mjs`, `node bettertest.mjs team`, `store` or `up`.
