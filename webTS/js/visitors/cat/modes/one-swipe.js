import { msg } from "../../../i18n.js?v=9f06a56ec3";
export const oneSwipe = {
    id: "zampata",
    label: msg("Una zampata"),
    title: msg("Sposta fino a 5 pezzi in un colpo"),
    *visit(cat) {
        yield* cat.swipe(5);
    },
};
