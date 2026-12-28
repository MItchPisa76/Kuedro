import { msg } from "../../../i18n.js?v=3c3cc98bf4";
export const oneByOne = {
    id: "uno",
    label: msg("Un pezzo alla volta"),
    title: msg("Annusa un pezzo, lo raspa, poi lo toglie o lo sposta; si lava o riposa e passa a un altro"),
    *visit(cat) {
        while (yield* cat.swipe(1))
            yield* cat.pause();
    },
};
