// The border between the game and whoever distributes it. The game knows no platform: beside a distributed copy of it there
// are three files, made outside (distribution/ of MItchPisa76/Kuedro, where the CI copies this file), and here is all the game expects of them.
//   distribution-config.json   what was chosen for this platform: the modules that are on, with their settings
//   offers.json                own ads, discount codes and bundles of levels of this platform
//   host.js                    only with the platform's own ads: createHost() speaks with its SDK
// Without them (data-distribution is not on <html>) the game is the plain one and asks for none of them.
export {};
