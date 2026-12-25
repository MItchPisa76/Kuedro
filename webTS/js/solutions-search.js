// «Trova le soluzioni» of build.html. The search of a figure is cut in parts that the server hands out (SQLServer
// figure-search.js), so it can be stopped, gone on with from another computer, and done by many at once. This page
// takes some parts, works on them for a few seconds (search-worker.ts), sends what it found and how far it got,
// and takes others. What the page shows is in SolutionsState.
import { SEARCH_VERSION } from "./cover-search.js?v=cdbcb04a44";
import { solutionsWord } from "./solution-counts.js?v=cdbcb04a44";
import { exchangeWork, sendSolutions } from "./shared-figures.js?v=cdbcb04a44";
/** Milliseconds: the longest go at one part (then another, so no hard part holds up the rest), and the work between two talks with the server. */
const SLICE = 1200, ROUND = 7000;
/** Parts taken at a time: few at first, more if they turn out to be short. */
const FIRST_TAKE = 8, MAX_TAKE = 64;
/** Milliseconds before asking again: no part is free, or the server does not answer. */
const WAIT = 4000, RETRY = 8000;
/** Solutions sent at a time: the server's limit. */
const BATCH = 1000;
/** No room for more solutions, on a server that cannot go on counting them. */
const stuck = (server) => server.full && server.saved === undefined;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const randomName = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
/** The worker, with an answer to wait for. */
function openWorker(code, onLook) {
    const w = new Worker(new URL("./search-worker.js?v=cdbcb04a44", import.meta.url), { type: "module" });
    const ask = (request, type) => new Promise((resolve, reject) => {
        w.onmessage = ({ data }) => {
            if (data.type === type)
                resolve(data);
            else if (data.type === "look")
                onLook(data.placed, data.nodes);
        };
        w.onerror = () => reject(new Error("worker"));
        w.postMessage(request);
    });
    return {
        plan: ask({ type: "open", code }, "plan").then((a) => a.plan),
        run: (part, watch) => ask({ type: "run", prefix: part.prefix, at: part.at, ms: SLICE, watch }, "end"),
        close: () => w.terminate(),
    };
}
/** ready: whether the server has the figure, once known. */
export function searchSolutions(code, ready, { onChange, onFirst, onLook }) {
    const state = { phase: "searching", server: null, waiting: false };
    const me = randomName();
    let watching = false, stopping = false, wake = () => { };
    const set = (change) => { Object.assign(state, change); onChange(); };
    /** Waits, but not after «Ferma». */
    const pause = (ms) => (stopping ? Promise.resolve() : Promise.race([wait(ms), new Promise((r) => { wake = r; })]));
    /** Asks the server until it answers; null if it never does before «Ferma», or did not even the first time. */
    const insist = async (ask) => {
        for (;;) {
            const answer = await ask();
            if (answer !== null) {
                if (state.waiting)
                    set({ waiting: false });
                return answer;
            }
            if (stopping || !state.server)
                return null;
            set({ waiting: true });
            await pause(RETRY);
        }
    };
    /** Works on these parts for a round: how far each one got. */
    const work = async (parts, worker) => {
        const reports = parts.map(({ part, at }) => ({ part, at, share: 0, nodes: 0, done: false })), solutions = [];
        const end = performance.now() + ROUND;
        let tried = 0;
        for (let left = reports; left.length && !stopping && performance.now() < end; left = left.filter((r) => !r.done))
            for (const r of left) {
                if (stopping || performance.now() >= end)
                    break;
                const got = await worker.run({ part: r.part, prefix: parts[reports.indexOf(r)].prefix, at: r.at }, watching);
                Object.assign(r, { at: got.at, share: got.share, nodes: r.nodes + got.nodes, done: got.at === null });
                solutions.push(...got.solutions);
                tried++;
            }
        // the parts not touched go back as they were: no report, the server frees them at the next exchange
        return { reports: reports.filter((r) => r.nodes), solutions, tried };
    };
    const run = async () => {
        let worker;
        try {
            worker = openWorker(code, onLook);
        }
        catch {
            return "unable";
        }
        try {
            const plan = await worker.plan;
            if (!(await ready))
                return "off";
            let take = FIRST_TAKE, report = [], extra = 0, first = true, withPlan = false;
            for (;;) {
                const answer = await insist(() => exchangeWork({ code, version: SEARCH_VERSION, worker: me, take: stopping ? 0 : take, report, extra, ...(withPlan ? { plan } : {}) }));
                if (answer === null)
                    return state.server ? "stopped" : "off";
                if (answer === "old")
                    return "old";
                if ("needPlan" in answer) {
                    if (withPlan)
                        return "off";
                    withPlan = true;
                    continue;
                }
                withPlan = false;
                report = [];
                extra = 0;
                set({ server: answer.state });
                if (answer.state.finished)
                    return "all";
                if (stuck(answer.state))
                    return "full";
                if (stopping)
                    return "stopped";
                if (!answer.work.length) {
                    await pause(WAIT);
                    continue;
                } // the others have them all
                const done = await work(answer.work, worker);
                take = Math.min(MAX_TAKE, done.tried >= answer.work.length ? answer.work.length * 2 : done.tried + 1);
                if (done.solutions.length && first) {
                    first = false;
                    onFirst(done.solutions[0]);
                }
                // the solutions before the report: a part is done only when what it gave is safe
                for (let i = 0; i < done.solutions.length; i += BATCH) {
                    const dropped = await insist(() => sendSolutions(code, done.solutions.slice(i, i + BATCH)));
                    if (dropped === null)
                        return "stopped";
                    extra += dropped;
                }
                report = done.reports;
            }
        }
        catch {
            return "unable";
        }
        finally {
            worker.close();
        }
    };
    run().then((phase) => set({ phase, waiting: false }));
    return {
        state,
        stop: () => {
            if (state.phase !== "searching")
                return;
            stopping = true;
            wake();
            set({ phase: "stopping" });
        },
        watch: (on) => { watching = on; },
    };
}
export function statusOf(server) {
    return { is: server.finished ? "done" : stuck(server) ? "full" : "open", server };
}
/** Asks the server how far the search of a figure is, without taking part in it. */
export async function searchStatus(code) {
    const answer = await exchangeWork({ code, version: SEARCH_VERSION, worker: "look", take: 0, report: [], extra: 0 });
    if (!answer || answer === "old")
        return { is: "unknown" };
    return "state" in answer ? statusOf(answer.state) : { is: "never" };
}
// ---------------------------------------------------------------- in words
/** "37%", "0,002%": never 100% before the end. */
function percent(share) {
    const p = Math.min(share * 100, 99.9);
    return p.toLocaleString("it-IT", p < 1 ? { maximumSignificantDigits: 1 } : { maximumFractionDigits: 1 }) + "%";
}
export function solutionsText({ phase, server, waiting }) {
    if (phase === "off")
        return "Il server non risponde: le soluzioni si tengono lì, riprova più tardi.";
    if (phase === "old")
        return "C'è una versione più nuova di questa pagina: ricaricala.";
    if (phase === "unable")
        return "Questo browser non riesce a cercarle.";
    if (!server)
        return phase === "stopped" ? "Ricerca fermata." : "Comincio a cercare…";
    const { solutions, saved = solutions } = server, many = (server.atLeast ? "almeno " : "") + solutionsWord(solutions);
    const found = solutions > saved ? `${many} (sul server le prime ${saved.toLocaleString("it-IT")})` : `${many} sul server`;
    if (server.finished)
        return solutions ? `Trovate tutte: ${found}.` : "Cercato tutto: nessuna soluzione.";
    if (phase === "full")
        return `${found}: per andare oltre il server va aggiornato.`;
    const so = `${found}, esplorato ${percent(server.share)}.`;
    if (waiting)
        return `${so} Il server non risponde, riprovo…`;
    if (phase === "stopping")
        return `${so} Mi fermo…`;
    if (phase === "stopped")
        return `${so} Si può riprendere da qui, anche da un altro computer.`;
    return so + (server.workers > 1 ? ` Stanno cercando ${server.workers} postazioni.` : "");
}
/** Whether the search is complete, in a few words («Soluzione da giocare» and build.html). */
export function statusText(status) {
    switch (status.is) {
        case "done": return "✓ Ricerca completata";
        case "open": return `Ricerca non completata (esplorato ${percent(status.server.share)})`;
        case "full": return "Ricerca non completata (per andare oltre il server va aggiornato)";
        case "never": return "Ricerca mai avviata: non si sa se le soluzioni sono tutte";
        case "unknown": return "Ricerca: non si sa se è completata, il server non risponde";
    }
}
