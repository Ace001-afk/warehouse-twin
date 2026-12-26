# Warehouse digital twin

An interactive 3D warehouse that runs in the browser, on a computer or a phone. Everything is simulated; no real warehouse is connected.

- Follow parcels, robots, forklifts, drones and trucks
- Ask questions in plain words, rewind the shift, compare two plans
- Live incidents: fallen boxes, a broken-down vehicle or a jammed belt. Traffic goes another way and a worker puts it right
- Twenty staff load trucks, unload, pick and check labels and returns in step with the real parcels, and two more fix incidents
- A best plan finder: set a goal, such as 98% on time at the lowest energy, and it searches 280 mixes of robots, forklifts and belt speed
- Guided tour: a voice, captions and music explain every feature in about 3 minutes, while the camera and the pages follow along. Voice and music were made with AI (Higgsfield)
- Weather and traffic: rain, storms and busy or jammed roads make trucks and inbound trailers late. See the delays, how the plan copes, and a test of six answers such as booking trucks early or keeping spare trucks
- Fire drill: start the alarm and watch everyone walk to six exits, over the steps across the belts. It shows how long it takes, where people crowd and which exit matters most, with 22 to 120 people, blocked exits or marshals
- Returns: a truck brings back what customers returned, checkers open each item, and it goes to the racks (a robot takes the pallet), to the maker or to recycling. The Returns page shows why things came back and lets you add checkers or start a rush
- Safety view: near misses between vehicles and people, as a floor heat map with the riskiest spots, and a before and after of slowing vehicles near people
- Team planner: set loaders, pickers, checkers and wages, and find the cheapest team that still loads on time
- Smarter storage: fast sellers in far aisles, the swaps that save the most driving, and a test of the result
- Breakdown forecast: which machine is likely to fail next, and planned service compared with waiting for a failure
- Carbon: CO₂ per parcel and per shift, from the energy used
- Layout editor: drag rack rows, chargers and docks, open a passage through the racks, test it against today, then rebuild the twin that way
- Live data: follow a shared sheet or a warehouse system in real time
- Your own data: run the warehouse on an Excel or CSV list of parcels and truck departures, in the browser only
- Cost in money: what the shift costs per hour and per parcel with your own prices, also in the plan comparison, the plan finder and the shift report
- An autopilot that tests each response in simulated futures, asks first or acts alone, and checks its own results
- Floor heatmaps, predictions with tested fixes, energy and service, and a shift report as PDF

Run it: `npm install`, `node build.mjs`, `node serve.mjs`, then open http://localhost:5180.

## Live data

Open "Use your own data" and paste a link. It needs a heading row with an arrival time and a destination. A due time, parcel number, weight, type and a truck list are optional.

- Google Sheet: set sharing to "Anyone with the link" and paste the address of the tab. Anyone with the link can read the sheet, so leave out names and addresses.
- Warehouse system: run the small bridge in `tools/live-server.mjs`. It needs only Node 18 or newer.

      node tools/live-server.mjs --key CHOOSE-A-KEY --store live-data.json
      curl -X POST http://127.0.0.1:8790/parcels -H "Authorization: Bearer CHOOSE-A-KEY" -d '{"id":"P1","arrival_time":"2026-12-24 08:15","destination":"Pune"}'

  Then paste `http://127.0.0.1:8790/feed?key=CHOOSE-A-KEY` as the link, on the same computer. With `--file export.csv` it serves a file that your system keeps writing, at `/feed.csv`. To use it from other devices, put it behind an https address.

Parcels and truck times come from the link. Vehicles, belts and workers are still simulated.


Tests: `node simtest.mjs 7`, `node parceltest.mjs 7 15`, `node collisiontest.mjs 7 20`, `node incidenttest.mjs 7 14`, `node findertest.mjs 0 near`, `node importtest.mjs`, `node tourtest.mjs`, `node safetytest.mjs`, `node returnstest.mjs 7`, `node drilltest.mjs`, `node roadtest.mjs`, `node bettertest.mjs team`, `store` or `up`, `node layouttest.mjs jam`, `node livetest.mjs`.

Workers: body shapes, skeleton and weights come from [MakeHuman / MPFB2](https://github.com/makehumancommunity/mpfb2) (CC0, public domain). `tools/people.py` dresses them and writes `web/models/person_*.bin`; it needs `pip install bpy scipy pillow` and the `mpfb2` data folder, which is also inside the `anny` package on PyPI.
