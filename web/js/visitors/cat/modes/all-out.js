import { msg } from "../../../i18n.js?v=fa6683778c";
export const allOut = {
    id: "tutto",
    label: msg("Scombussola tutto"),
    title: msg("Butta fuori tutti i pezzi, poi ci gioca finché non rientrano"),
    *visit(cat) {
        yield* cat.swipe(Infinity);
        yield* cat.play();
    },
};
