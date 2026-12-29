import { msg } from "../../../i18n.js?v=9d3ffc640d";
export const oneSwipe = {
    id: "zampata",
    label: msg("Una zampata"),
    title: msg("Sposta fino a 5 pezzi in un colpo"),
    *visit(cat) {
        yield* cat.swipe(5);
    },
};
