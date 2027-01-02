import { msg } from "../../../i18n.js?v=0cd535ab44";
export const oneSwipe = {
    id: "zampata",
    label: msg("Una zampata"),
    title: msg("Sposta fino a 5 pezzi in un colpo"),
    *visit(cat) {
        yield* cat.swipe(5);
    },
};
