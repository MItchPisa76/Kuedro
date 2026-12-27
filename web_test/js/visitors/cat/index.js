import { createCat } from "./model.js?v=6077faeef8";
import { oneSwipe } from "./modes/one-swipe.js?v=6077faeef8";
import { oneByOne } from "./modes/one-by-one.js?v=6077faeef8";
import { allOut } from "./modes/all-out.js?v=6077faeef8";
export const cat = {
    id: "gatto",
    name: "Gatto", icon: "🐈",
    about: "Se non fai nessuna mossa per un po' arriva un gatto e sposta i pezzi messi, mai quelli fissi; ↶ li rimette a posto",
    settings: { on: "cat", after: "catAfter", mode: "catMode", stays: "catStays", permanent: "catPermanent" },
    modes: [oneSwipe, oneByOne, allOut],
    body: createCat,
    reactions: { scratch: "scratch", hit: "cat", play: "play" },
    says: {
        hit: "Miao! Il gatto scombussola i pezzi. Tocca il gatto: scappa e la figura torna com'era.",
        hitForGood: "Miao! Il gatto scombussola i pezzi. Tocca il gatto per scacciarlo; con ↶ i pezzi tornano a posto.",
        putBack: "Via! Il gatto è scappato e la figura torna com'era.",
    },
};
