// The parcels and truck times of an imported day, or null for the demo's own random ones. Every Sim on this page or in this worker uses it.
export let FEED = null;
// DAY: a whole day to test plans on. With live data that is the busiest day in the list, otherwise the imported day itself.
export let DAY = null;
export const setFeed = (f, day = f) => { FEED = f; DAY = day; }, dayStart = () => FEED ? FEED.start : 360; // minutes after midnight at which the simulated clock starts

