import { createCat } from "./model.js?v=9f5d08cb0e";
import { oneSwipe } from "./modes/one-swipe.js?v=9f5d08cb0e";
import { oneByOne } from "./modes/one-by-one.js?v=9f5d08cb0e";
import { allOut } from "./modes/all-out.js?v=9f5d08cb0e";
export const cat = {
    id: "gatto",
    settings: { on: "cat", after: "catAfter", mode: "catMode", permanent: "catPermanent" },
    modes: [oneSwipe, oneByOne, allOut],
    body: createCat,
    reactions: { hit: "cat", play: "play" },
    says: {
        hit: "Miao! Il gatto scombussola i pezzi. Tocca il gatto: scappa e la figura torna com'era.",
        hitForGood: "Miao! Il gatto scombussola i pezzi. Tocca il gatto per scacciarlo; con ↶ i pezzi tornano a posto.",
        putBack: "Via! Il gatto è scappato e la figura torna com'era.",
    },
};
