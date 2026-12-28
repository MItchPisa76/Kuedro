import test from "node:test";
import assert from "node:assert/strict";
import { newAddress } from "../js/old-address.js";

test("the viewer's old address goes to the new one, with its parameters", () => {
  const site = "https://mitchpisa76.github.io/Kuedro/";
  assert.equal(newAddress(site + "web/viewer.html?goal=Pyramid2&id=3&ui=0#x"), site + "viewer/?goal=Pyramid2&id=3&ui=0#x");
  assert.equal(newAddress(site + "webTS/viewer.html"), site + "viewerTS/");
  for (const page of ["viewer/?id=1", "viewerTS/", "web_test/viewer.html", "web/pezzi.html", "web/", "web/?admin=0", "admin/?admin=1", "web_test/?admin=1"]) assert.equal(newAddress(site + page), null);
  assert.equal(newAddress("http://localhost:8000/viewer.html"), null);
});

test("?admin=1 goes to /admin, with the profile and the rest as they were written", () => {
  const site = "https://mitchpisa76.github.io/Kuedro/";
  assert.equal(newAddress(site + "web/?admin=1"), site + "admin/");
  assert.equal(newAddress(site + "web/index.html?goal=Cube4x4x4&admin=1&profile=la%20scuola#x"), site + "admin/?goal=Cube4x4x4&profile=la%20scuola#x");
  assert.equal(newAddress(site + "webTS/?admin=true&profile=scuola"), site + "adminTS/?profile=scuola");
});
