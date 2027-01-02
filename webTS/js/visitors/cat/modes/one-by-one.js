import { msg } from "../../../i18n.js?v=f55b72a0de";
export const oneByOne = {
    id: "uno",
    label: msg("Un pezzo alla volta"),
    title: msg("Annusa un pezzo, lo raspa, poi lo toglie o lo sposta; si lava o riposa e passa a un altro"),
    *visit(cat) {
        while (yield* cat.swipe(1))
            yield* cat.pause();
    },
};
