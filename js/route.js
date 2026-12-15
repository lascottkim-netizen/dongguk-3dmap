// Walking routes over the prepared footpath graph.
// Edge kind: 0 footpath, 1 road where no footway is mapped, 2 estimated connection.

const METERS_PER_DEG_LAT = 111320;
const METERS_PER_DEG_LON = 111320 * Math.cos((37.5585 * Math.PI) / 180);

export function metersBetween(lon1, lat1, lon2, lat2) {
  const dx = (lon2 - lon1) * METERS_PER_DEG_LON;
  const dy = (lat2 - lat1) * METERS_PER_DEG_LAT;
  return Math.hypot(dx, dy);
}

export function indexGraph(graph) {
  const adj = Array.from({ length: graph.nodes.length }, () => []);
  for (const [a, b, meters, kind] of graph.edges) {
    const cost = meters * (kind === 0 ? 1 : kind === 1 ? 2 : 2.5);
    adj[a].push({ to: b, meters, kind, cost });
    adj[b].push({ to: a, meters, kind, cost });
  }
  return adj;
}

function nearestNode(graph, lon, lat) {
  let best = 0;
  let bestD = Infinity;
  const nodes = graph.nodes;
  for (let i = 0; i < nodes.length; i += 1) {
    const d = metersBetween(lon, lat, nodes[i][0], nodes[i][1]);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, meters: bestD };
}

function dijkstra(adj, start, goal) {
  const dist = new Map([[start, 0]]);
  const prev = new Map();
  const heap = [[0, start]];
  const seen = new Uint8Array(adj.length);
  while (heap.length) {
    let bestI = 0;
    for (let i = 1; i < heap.length; i += 1) {
      if (heap[i][0] < heap[bestI][0]) bestI = i;
    }
    const [d, u] = heap.splice(bestI, 1)[0];
    if (seen[u]) continue;
    seen[u] = 1;
    if (u === goal) break;
    for (const edge of adj[u]) {
      const nd = d + edge.cost;
      if (nd < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, nd);
        prev.set(edge.to, { from: u, meters: edge.meters, kind: edge.kind });
        heap.push([nd, edge.to]);
      }
    }
  }
  return { prev, seen };
}

function pathHops(prev, start, goal) {
  if (start === goal) return [];
  const hops = [];
  let cur = goal;
  const guard = prev.size + 2;
  while (cur !== start) {
    const step = prev.get(cur);
    if (!step || hops.length > guard) return null;
    hops.push({ from: step.from, to: cur, meters: step.meters, kind: step.kind });
    cur = step.from;
  }
  hops.reverse();
  return hops;
}

function hopsToRuns(hops, nodes) {
  const runs = [];
  for (const hop of hops) {
    const from = nodes[hop.from];
    const to = nodes[hop.to];
    const last = runs[runs.length - 1];
    if (last && last.kind === hop.kind) {
      last.coordinates.push([to[0], to[1]]);
      last.meters += hop.meters;
    } else {
      runs.push({
        kind: hop.kind,
        meters: hop.meters,
        coordinates: [
          [from[0], from[1]],
          [to[0], to[1]],
        ],
      });
    }
  }
  return runs;
}

function closestBridge(nodes, fromSet, toSet) {
  const cell = 80;
  const grid = new Map();
  for (let i = 0; i < nodes.length; i += 1) {
    if (!toSet[i]) continue;
    const x = (nodes[i][0] - 126.99) * METERS_PER_DEG_LON;
    const y = (nodes[i][1] - 37.558) * METERS_PER_DEG_LAT;
    const key = `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
    let bucket = grid.get(key);
    if (!bucket) grid.set(key, (bucket = []));
    bucket.push([i, x, y]);
  }
  let best = Infinity;
  let pair = null;
  for (let i = 0; i < nodes.length; i += 1) {
    if (!fromSet[i]) continue;
    const x = (nodes[i][0] - 126.99) * METERS_PER_DEG_LON;
    const y = (nodes[i][1] - 37.558) * METERS_PER_DEG_LAT;
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    const rings = Math.min(16, Math.ceil(best / cell) + 1);
    for (let r = 0; r <= rings; r += 1) {
      for (let ox = -r; ox <= r; ox += 1) {
        for (let oy = -r; oy <= r; oy += 1) {
          if (r !== 0 && Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
          const bucket = grid.get(`${cx + ox},${cy + oy}`);
          if (!bucket) continue;
          for (const [j, x2, y2] of bucket) {
            const d = Math.hypot(x - x2, y - y2);
            if (d < best) {
              best = d;
              pair = [i, j, d];
            }
          }
        }
      }
      if (best <= r * cell) break;
    }
  }
  return pair;
}

function connector(place, node, meters) {
  if (meters < 0.8) return null;
  return {
    kind: meters >= 8 ? 2 : 0,
    meters,
    coordinates: [
      [place.lon, place.lat],
      [node[0], node[1]],
    ],
  };
}

function tally(segments) {
  const meters = { foot: 0, road: 0, estimated: 0, total: 0 };
  for (const seg of segments) {
    if (seg.kind === 0) meters.foot += seg.meters;
    else if (seg.kind === 1) meters.road += seg.meters;
    else meters.estimated += seg.meters;
  }
  meters.total = meters.foot + meters.road + meters.estimated;
  return meters;
}

/**
 * Route along mapped footpaths. Roads fill gaps in the footway network.
 * Straight estimated segments join a place to the path, and bridge components
 * that still do not meet.
 */
export function planRoute(graph, adj, start, end) {
  const nodes = graph.nodes;
  const a = nearestNode(graph, start.lon, start.lat);
  const b = nearestNode(graph, end.lon, end.lat);
  const forward = dijkstra(adj, a.index, b.index);
  let hops = pathHops(forward.prev, a.index, b.index);
  let bridge = null;

  if (!hops) {
    const backward = dijkstra(adj, b.index, -1);
    const pair = closestBridge(nodes, forward.seen, backward.seen);
    if (!pair) return { ok: false, segments: [], meters: tally([]), bridgeMeters: 0 };
    const [left, right, gap] = pair;
    const leftHops = pathHops(forward.prev, a.index, left) || [];
    const rightSearch = dijkstra(adj, right, b.index);
    const rightHops = pathHops(rightSearch.prev, right, b.index) || [];
    hops = leftHops.concat(rightHops);
    bridge = { after: leftHops.length, gap, left, right };
  }

  const segments = [];
  const startJoin = connector(start, nodes[a.index], a.meters);
  if (startJoin) segments.push(startJoin);
  if (bridge) {
    segments.push(...hopsToRuns(hops.slice(0, bridge.after), nodes));
    segments.push({
      kind: 2,
      meters: bridge.gap,
      coordinates: [
        [nodes[bridge.left][0], nodes[bridge.left][1]],
        [nodes[bridge.right][0], nodes[bridge.right][1]],
      ],
    });
    segments.push(...hopsToRuns(hops.slice(bridge.after), nodes));
  } else {
    segments.push(...hopsToRuns(hops, nodes));
  }
  const endJoin = connector(end, nodes[b.index], b.meters);
  if (endJoin) segments.push(endJoin);

  const usable = segments.filter((seg) => seg.coordinates.length >= 2);
  return {
    ok: usable.length > 0,
    segments: usable,
    meters: tally(usable),
    bridgeMeters: bridge ? bridge.gap : 0,
  };
}
