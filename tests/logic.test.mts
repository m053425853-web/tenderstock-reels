import { findHeader, group, assign, number } from "../src/lib/import.ts";
import { understand } from "../src/lib/assistant.ts";
import assert from "node:assert/strict";
const rows = [["ACME CLEARANCE LIST"], [], ["STYLE","COLOR CODE","SIZE","UPC","Composition","C.O.O.","QTY","PRICE"],
 ["AB100","BLK01","US 8 / EU 41",12345678905,"80% Leather","Vietnam",100,"$40.00"],["","","US 9 / EU 42",12345678912,"","",200,"$40.00"],["AB100","WHT02","42","712345678904","","",50,38.5],["AB200","","M","","","","1,200","12,50"],["TOTAL","","","","","",1550,""],["AB300","RED","L","","","",0,5]];
const h = findHeader(rows); assert.equal(h.header, 2); assert.deepEqual(h.mapping, { style:0,color:1,size:2,upc:3,comp:4,origin:5,qty:6,price:7 });
const { groups, skipped } = group(rows, h.header, h.mapping);
assert.equal(groups.length, 3); assert.equal(skipped, 2); assert.equal(groups[0].quantity, 300); assert.equal(groups[0].total, 12000); assert.equal(groups[0].specs.unit_price, 40);
assert.deepEqual(groups[0].variants[0], { us:"8", eu:"41", qty:100, upc:"012345678905" }); assert.equal(groups[1].variants[0].size, "42"); assert.equal(groups[2].quantity, 1200); assert.equal(groups[2].total, 15000); assert.equal(groups[2].specs.color, undefined);
assert.deepEqual(assign(["AB100_WHT02_1.jpg","ab100-blk01.png","IMG_1.jpg"], groups), [1,0,2]); assert.equal(number("1.234,50"), 1234.5); assert.equal(number("1,234.50"), 1234.5); assert.equal(number("1,234"), 1234);
assert.deepEqual(understand("תמצא 20 חברות לריהוט"), { do:"find", n:20, source:"companies", q:"ריהוט", city:"", category:"home" });
assert.equal(understand("תכין דוח שבועי").days, 7); assert.equal(understand("תכין דוח חודשי").days, 30);
assert.deepEqual(understand("תנסח מייל למוסדות בבני ברק"), { do:"draft", kind:"institution", city:"בני ברק" });
assert.deepEqual(understand("מצא 15 בתי ספר בירושלים"), { do:"find", n:15, source:"education", q:"", city:"ירושלים", category:"education" });
assert.equal(understand("תפעיל קמפיין").do, "campaign"); assert.equal(understand("תריץ איסוף מכרזים").do, "run"); assert.equal(understand("מה ממתין לאישור").do, "pending"); assert.equal(understand("שלום").do, "help");
assert.equal(understand("Find 20 furniture companies").q, "ריהוט"); assert.equal(understand("Write an email to schools in Bnei Brak").city, "בני ברק");
console.log("unit ok");
