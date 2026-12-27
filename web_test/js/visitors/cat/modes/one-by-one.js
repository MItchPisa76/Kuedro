export const oneByOne = {
    id: "uno",
    label: "Un pezzo alla volta",
    title: "Sposta un pezzo, si lava o riposa, poi ne sposta un altro, finché ce ne sono",
    *visit(cat) {
        while (yield* cat.swipe(1))
            yield* cat.pause();
    },
};
