import { msg } from "../../../i18n.js?v=3c3cc98bf4";
export const allOut = {
    id: "tutto",
    label: msg("Scombussola tutto"),
    title: msg("Butta fuori tutti i pezzi, poi ci gioca finché non rientrano"),
    *visit(cat) {
        yield* cat.swipe(Infinity);
        yield* cat.play();
    },
};
