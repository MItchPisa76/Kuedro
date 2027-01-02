import { msg } from "../../../i18n.js?v=9af346041b";
export const oneSwipe = {
    id: "zampata",
    label: msg("Una zampata"),
    title: msg("Sposta fino a 5 pezzi in un colpo"),
    *visit(cat) {
        yield* cat.swipe(5);
    },
};
