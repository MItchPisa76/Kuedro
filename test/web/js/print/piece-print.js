export class PiecePrint {
    meshes = [];
    /** it has just appeared, and shines */
    shine = null;
    /** where the piece was when it was put on ("": none), and with which groove */
    place = "";
    gap = 0;
    /** One more frame of the shine. */
    step(dt) { if (this.shine && !this.shine.step(dt))
        this.shine = null; }
    /** The parts for a piece that is at `place` ("": nowhere, no print); only where something changed. ready: it may appear now; make: its parts. */
    put(decals, place, gap, ready, make) {
        const again = !!place && this.place === place; // it stays: at most the groove changed
        if (place && !again && !ready)
            place = "";
        if (place === this.place && (!place || gap === this.gap))
            return;
        this.clear();
        [this.place, this.gap] = [place, gap];
        if (place)
            this.meshes = make();
        if (this.meshes.length && !again)
            this.shine = decals.shine(this.meshes);
    }
    clear() {
        this.shine?.stop();
        this.shine = null;
        this.place = "";
        for (const m of this.meshes) {
            m.removeFromParent();
            m.geometry.dispose();
        }
        this.meshes = [];
    }
}
