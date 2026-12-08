import {test} from "node:test";
import assert from "node:assert/strict";
import {visibleJoint} from "./coach-overlay.ts";
test("only confidently visible in-frame points can render",()=>{
 const p={x:.5,y:.5,visibility:.9,presence:.9};
 assert.equal(visibleJoint(p),true);
 for(const change of [{x:1.01},{y:-.01},{visibility:.59},{presence:.59},{visibility:NaN},{presence:Infinity},{x:NaN},{visibility:undefined}]) assert.equal(visibleJoint({...p,...change}),false);
 assert.equal(visibleJoint({x:.5,y:.5,visibility:.9}),true);
});
