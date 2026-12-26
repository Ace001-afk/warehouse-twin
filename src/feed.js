// The parcels and truck times of an imported day, or null for the demo's own random ones. Every Sim on this page or in this worker uses it.
export let FEED = null;
export const setFeed = f => { FEED = f; }, dayStart = () => FEED ? FEED.start : 360; // minutes after midnight at which the simulated clock starts

