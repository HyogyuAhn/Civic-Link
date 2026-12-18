import assert from 'node:assert/strict'
import test from 'node:test'
import directory from '../src/offices.json' with { type: 'json' }
import { fetchRoads, roadRequest, selectRoads, destination } from '../src/distance.ts'
import { carbonFor, defaultTravel, mass, savingsLabel, sheetGrams } from '../src/carbon.ts'
import { impactFor, summaryFor } from '../src/impact.ts'
import { guides } from '../src/steps.ts'

const near = { name: '가까운 곳', roundTripKm: 2.68, approximate: false }
const nearby = { center: near, passport: { ...near, roundTripKm: 8 } }
const auto = { ...defaultTravel, nearby }

test('answer footer shows a missing destination or the same share as the totals panel', () => {
  const move = { id:'move', visit:true }, passport = { id:'first', visit:true }
  const data = {rows:[move, passport], papers:0}
  const travel = {...defaultTravel, distances:{center:2.18}}
  const {breakdown} = carbonFor(data, travel)
  assert.equal(savingsLabel(breakdown, [move]), '예상 절감 414.2 g CO₂')
  assert.equal(savingsLabel(breakdown, [passport]), '여권 접수처 거리 확인')
  const ready = carbonFor(data, {...travel, distances:{center:2.18, passport:8}})
  assert.equal(savingsLabel(ready.breakdown, [passport]), '예상 절감 1.52 kg CO₂')
  const both = carbonFor({rows:[move, {id:'resident', visit:true}], papers:0}, travel)
  assert.equal(savingsLabel(both.breakdown, [move]), '예상 절감 207.1 g CO₂')
  assert.equal(savingsLabel(both.breakdown, both.breakdown), '예상 절감 414.2 g CO₂')
})

test('no sample trip is assigned when the user has not set a distance', () => {
  const zero = carbonFor(impactFor([]), defaultTravel)
  assert.equal(zero.grams, 0)
  assert.equal(zero.partial, false)
  const paper = carbonFor(impactFor(['resident']), defaultTravel)
  assert.equal(paper.grams, sheetGrams)
  assert.ok(paper.partial && !paper.empty)
  assert.ok(carbonFor(impactFor(['renew']), defaultTravel).empty)
  assert.equal(mass(1000).label, '1 kg')
  assert.equal(mass(5.18).label, '5.18 g')
})

test('road round trips count once, with different destinations per service', () => {
  const result = carbonFor(impactFor(['resident','resident','renew','passport','first']), auto)
  assert.equal(result.trips, 2)
  assert.equal(result.km, 10.68)
  assert.equal(result.grams, 10.68 * 190 + 5.18)
  assert.ok(!result.partial && !result.combinable)
  const combined = carbonFor(impactFor(['resident','family','renew']), {...auto, together:true})
  assert.equal(combined.trips, 2)
  assert.equal(combined.km, 10.68)
  assert.equal(combined.paper, 10.36)
  assert.equal(carbonFor(impactFor(['resident']), { ...auto, vehicle:'걷기·자전거' }).grams, 5.18)
  assert.equal(carbonFor(impactFor(['renew']), { ...auto, vehicle:'전기차' }).grams, 8 * 94)
})

test('jurisdiction, manual distance, zero-distance and already processed trips', () => {
  assert.equal(destination('nationalTax'), undefined)
  assert.equal(carbonFor(impactFor(['move','nationalTax']), { ...auto, km:4, together:true }).trips, 2)
  const mixed = impactFor(['nationalTax','resident'])
  assert.equal(carbonFor(mixed, auto).partial, true)
  assert.equal(carbonFor(mixed, { ...auto, km:4 }).km, 6.68)
  for (const km of [-1, NaN, Infinity]) assert.equal(carbonFor(mixed, { ...auto, km }).partial, true)
  assert.equal(carbonFor(impactFor(['move']), { ...defaultTravel, km:0 }).empty, false)
  assert.equal(carbonFor({ rows:[{id:'leaseDate', visit:false}], papers:0 }, auto).trips, 0)
})

const point = { latitude:37.50011, longitude:127.00098, accuracy:20 }
const offices = {
  center:[['먼 곳',37.55,127],['강 건너',37.51,127.000181],['도로 인접',37.52,127]],
  publicCenters:[['주민센터',37.530008,127]],
  passport:[['구청',37.52,127.1]], district:[['인근 지점',37.505,127]],
}

test('road request only contains coarse origin and up to three public coordinates per requested category', () => {
  const result = roadRequest(point, offices, ['center','center'])
  assert.deepEqual(result.payload, {origin:[127.001,37.5],offices:[[127.00018,37.51],[127,37.52],[127,37.53001]]})
  assert.deepEqual(result.candidates.map(c => c.name), ['강 건너','도로 인접','주민센터'])
  for (const change of [{latitude:NaN}, {accuracy:15000}, {accuracy:-1}, {longitude:0}, {latitude:33}])
    assert.equal(roadRequest({...point, ...change}, offices, ['center','passport']), undefined)
  assert.equal(roadRequest(point, offices, []), undefined)
})

test('one lookup before chatting supplies the right distance for later renewals and moves', async t => {
  const lookup = roadRequest(point, offices)
  assert.deepEqual(lookup.candidates.map(candidate => candidate.kind),
    ['center', 'center', 'center', 'passport', 'passport'])
  const post = t.mock.method(globalThis, 'fetch', async () => Response.json({
    routes:[{outbound:1000, inbound:1180}, null, null, null, {outbound:3500, inbound:4500}],
  }))
  const {nearby} = await fetchRoads(lookup, new AbortController().signal)
  const travel = {...defaultTravel, nearby}
  assert.equal(carbonFor(impactFor([]), travel).grams, 0)
  assert.equal(carbonFor(impactFor(['renew']), travel).grams, 1520)
  assert.equal(mass(carbonFor(impactFor(['move']), travel).grams).label, '414.2 g')
  const both = carbonFor(impactFor(['renew', 'move']), travel)
  assert.equal(both.km, 10.18)
  assert.equal(both.partial, false)
  assert.equal(post.mock.callCount(), 1)
  assert.equal(carbonFor(impactFor(['renew']), {...travel, nearby:undefined}).empty, true)
})

test('partial road results never substitute another office type for the missing route', () => {
  const { candidates } = roadRequest(point, offices)
  for (const kind of ['center', 'passport']) {
    const routes = candidates.map(c => c.kind === kind ? {outbound:1000,inbound:1000} : null)
    const nearby = selectRoads(candidates, routes)
    const travel = {...defaultTravel, nearby}
    const missing = kind === 'center' ? 'renew' : 'move'
    assert.equal(carbonFor(impactFor([missing]), travel).empty, true)
    assert.equal(carbonFor(impactFor(['move','renew']), travel).grams, 380)
  }
})

test('road POST keeps the WebKit origin and only sends the consented coordinates to the local app', async t => {
  const lookup = roadRequest(point, offices, ['center'])
  const signal = new AbortController().signal
  const post = t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/road-distance')
    assert.equal(options.method, 'POST')
    assert.equal(options.mode, 'cors')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.signal, signal)
    assert.deepEqual(JSON.parse(options.body), {consent:true, ...lookup.payload})
    return Response.json({routes:[{outbound:1100, inbound:1250}, null, null]})
  })
  const result = await fetchRoads(lookup, signal)
  assert.equal(result.nearby.center.roundTripKm, 2.35)
  assert.equal(post.mock.callCount(), 1)
})

test('origin rejection, rate limit, route outage and unavailable round trip are distinct and safe', async t => {
  const lookup = roadRequest(point, offices, ['center'])
  const responses = [403,429,503,200]
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({detail:'private details', routes:[null,null,null]}, {status: responses.shift()}))
  for (const reason of [/거부/, /요청이 많/, /서비스/, /경로/]) {
    const result = await fetchRoads(lookup, new AbortController().signal)
    assert.match(result.error, reason)
    assert.doesNotMatch(result.error, /private details/)
    assert.equal(result.nearby, undefined)
  }
})

test('choose smallest round trip including asymmetric return, drop all coordinates and mark proxy locations', () => {
  const { candidates } = roadRequest(point, offices, ['center','passport'])
  const stops = selectRoads(candidates, [
    {outbound:1400, inbound:6200},
    {outbound:2450, inbound:3027.5},
    null,
    {outbound:1111.1, inbound:1897.8},
    null,
  ])
  assert.deepEqual(stops, {
    centers:[
      {name:'도로 인접',roundTripKm:5.48,approximate:false},
      {name:'강 건너',roundTripKm:7.6,approximate:false},
    ],
    center:{name:'도로 인접',roundTripKm:5.48,approximate:false},
    passport:{name:'인근 지점',roundTripKm:3.01,approximate:true},
  })
  const result = carbonFor(impactFor(['renew']), {...defaultTravel, nearby:stops})
  assert.equal(result.km, 3.01)
  assert.equal(result.grams, 3.01 * 190)
})

test('unusable or missing legs never count as straight-line trips, optional manual km apply only to missing destinations', () => {
  const { candidates } = roadRequest(point, offices, ['center','passport'])
  const valid = {outbound:1300,inbound:2200}
  for (const routes of [null, {}, [valid], candidates.map(() => null)]) {
    assert.deepEqual(selectRoads(candidates, routes), {})
  }
  for (const inbound of [null, undefined, 0, -1, '300', NaN, Infinity, 1000001]) {
    const stops = selectRoads(candidates, [valid, null, null, {outbound:200,inbound}, null])
    assert.equal(stops.passport, undefined)
    const travel = {...defaultTravel, nearby:stops}
    assert.ok(carbonFor(impactFor(['renew']), travel).empty)
    assert.equal(carbonFor(impactFor(['renew','resident']), {...travel, km:2}).km, 5.5)
  }
})

test('the offline office directory contains named locations in Korea', () => {
  assert.ok(directory.center.length + directory.publicCenters.length >= 3400)
  assert.ok(directory.passport.length + directory.district.length + directory.publicOffices.length >= 230)
  for (const items of Object.values(directory).filter(Array.isArray)) {
    for (const [name,lat,lon] of items) {
      assert.ok(name && lat >= 33 && lat <= 38.7 && lon >= 124 && lon <= 132)
    }
  }
  const result = roadRequest({latitude:37.5665, longitude:126.978, accuracy:15}, directory, ['center','passport'])
  assert.deepEqual(result.candidates.map(c => c.kind), ['center','center','center','passport','passport','passport'])
  assert.equal(result.payload.offices.length, 6)
})

test('a confirmed move uses the chosen center as a comparison, with no made-up trip distance', () => {
  assert.equal(destination('move'), 'center')
  const move = impactFor(['move'])
  assert.equal(carbonFor(move, defaultTravel).empty, true)
  const { candidates } = roadRequest(point, offices, ['center'])
  const nearby = selectRoads(candidates, [
    {outbound:1500, inbound:2500}, {outbound:1000, inbound:1320}, null,
  ])
  assert.deepEqual(nearby.centers.map(row => row.roundTripKm), [2.32, 4])
  assert.equal(JSON.stringify(nearby).includes('coordinate'),false)
  assert.deepEqual(nearby.center, nearby.centers[0])
  assert.equal(mass(carbonFor(move, { ...defaultTravel, nearby }).grams).label, '440.8 g')
  const chosen = { ...nearby, center:nearby.centers[1] }
  assert.equal(carbonFor(move, { ...defaultTravel, nearby:chosen }).grams, 760)
  assert.equal(carbonFor(move, { ...defaultTravel, km:3 }).grams, 570)
  assert.equal(carbonFor(impactFor(['resident','move']), { ...auto, together:true }).trips, 1)
  assert.equal(carbonFor(impactFor([]), { ...auto, nearby }).grams, 0)
})

const confirmed = (source, action) => ({
  question: source.label, result: {status:'responded', sources:[source], laws:[]},
  resolution: {resolved:true, savings:[action]},
})
const moving = confirmed(guides.move.tasks[0], {id:'move', visit:true})
const mailed = confirmed(guides.first.tasks[1], {id:'first', pickup:true})

test('a passport uses its own route, leaving the previously calculated move intact until measured', () => {
  const summary = summaryFor([moving, mailed])
  const previous = { ...near, roundTripKm:2.18 }
  const partial = carbonFor(summary, {...defaultTravel, nearby:{center:previous}})
  assert.ok(partial.partial && !partial.empty)
  assert.equal(partial.trips, 2)
  assert.equal(mass(partial.grams).label, '414.2 g')
  assert.equal(partial.breakdown[1].partial, true)
  const full = carbonFor(summary, {...defaultTravel, nearby:{center:previous, passport:nearby.passport}})
  assert.equal(full.partial, false)
  assert.equal(full.km, 10.18)
  assert.equal(full.breakdown[1].grams, 8*190)
  assert.equal(carbonFor(summary, {...defaultTravel, distances:{center:2.18}}).partial, true)
  const manual = carbonFor(summary, {...defaultTravel, distances:{center:2.18, passport:8}})
  assert.deepEqual(manual, full)
  const updated = carbonFor(summary, {...auto, distances:{center:2.18, passport:8}})
  assert.equal(updated.km, 10.68)
  assert.equal(updated.breakdown[1].grams, full.breakdown[1].grams)
})

test('confirmed steps vary by action count, destination, transport and omitted paper', () => {
  const bothTrips = confirmed(guides.first.tasks[1], {id:'first', pickup:true, revisit:true, paper:true, sheets:2})
  const summary = summaryFor([bothTrips, bothTrips, mailed])
  const full = carbonFor(summary, auto)
  assert.equal(full.combinable, false)
  assert.equal(full.km, 16)
  assert.equal(full.grams, 16*190 + 2*sheetGrams)
  assert.equal(full.breakdown[0].grams, full.grams)
  assert.equal(carbonFor(summary, {...auto, vehicle:'전기차'}).grams, 16*94 + 2*sheetGrams)
  assert.equal(carbonFor(summary, {...auto, vehicle:'걷기·자전거'}).grams, 2*sheetGrams)
  const pending = carbonFor(summary, defaultTravel)
  assert.ok(pending.partial && pending.breakdown[0].partial)
  assert.equal(pending.grams, 2*sheetGrams)
  assert.equal(carbonFor(summaryFor([moving]), auto).grams, carbonFor(summaryFor([mailed]), {
    ...auto, nearby:{passport:near},
  }).grams)
})

test('one shared trip is split across its services without diluting separate print savings', () => {
  const copy = confirmed(guides.resident.tasks[1], {id:'resident', visit:true, paper:true, sheets:3})
  const summary = summaryFor([moving, copy, mailed])
  const shared = carbonFor(summary, auto)
  assert.equal(shared.trips, 2)
  assert.equal(shared.grams, 10.68*190 + 3*sheetGrams)
  assert.deepEqual(shared.breakdown.map(row => row.shared), [true, true, false])
  assert.equal(shared.breakdown[0].grams, 2.68*190/2)
  assert.equal(shared.breakdown[1].grams, 2.68*190/2 + 3*sheetGrams)
  const separate = carbonFor(summary, {...auto, together:false})
  assert.equal(separate.trips, 3)
  assert.equal(separate.grams, 13.36*190 + 3*sheetGrams)
  assert.ok(separate.breakdown.every(row => !row.shared))
})
