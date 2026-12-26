import test from "node:test";
import assert from "node:assert/strict";
import { newAddress } from "../js/old-address.js";

test("the viewer's old address goes to the new one, with its parameters", () => {
  const site = "https://mitchpisa76.github.io/Kuedro/";
  assert.equal(newAddress(site + "web/viewer.html?goal=Pyramid2&id=3&ui=0#x"), site + "viewer/?goal=Pyramid2&id=3&ui=0#x");
  assert.equal(newAddress(site + "webTS/viewer.html"), site + "viewerTS/");
  for (const page of ["viewer/?id=1", "viewerTS/", "web_test/viewer.html", "web/pezzi.html"]) assert.equal(newAddress(site + page), null);
  assert.equal(newAddress("http://localhost:8000/viewer.html"), null);
});
