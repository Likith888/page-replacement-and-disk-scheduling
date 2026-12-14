/* Browser-side simulations for the GitHub Pages build. */

(() => {
  "use strict";

  const PAGE_ALGORITHMS = {
    FIFO: simulateFifo,
    LRU: simulateLru,
    Optimal: simulateOptimal,
  };

  function parseInteger(value, fieldName) {
    if (typeof value === "number" && Number.isSafeInteger(value)) return value;
    if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
      const parsed = Number(value.trim());
      if (Number.isSafeInteger(parsed)) return parsed;
    }
    throw new Error(`${fieldName} must be a valid integer.`);
  }

  function parseIntParam(value, fieldName, min, max) {
    const parsed = parseInteger(value, fieldName);
    if (parsed < min || parsed > max) {
      throw new Error(`${fieldName} must be between ${min} and ${max} (got ${parsed}).`);
    }
    return parsed;
  }

  function parseIntegerSequence(rawValue, fieldName, min, max, maxLength) {
    let values;
    if (Array.isArray(rawValue)) {
      if (rawValue.length === 0) throw new Error(`${fieldName} cannot be empty.`);
      values = rawValue.map((value, index) => {
        try {
          return parseInteger(value, `${fieldName} item at index ${index}`);
        } catch {
          throw new Error(`${fieldName} item at index ${index} must be an integer.`);
        }
      });
    } else if (typeof rawValue === "string") {
      const input = rawValue.trim();
      if (!input) throw new Error(`${fieldName} cannot be empty.`);
      values = input.split(/[\s,;]+/).map((token) => {
        if (!/^-?\d+$/.test(token) || !Number.isSafeInteger(Number(token))) {
          throw new Error(
            `Invalid token '${token}' in ${fieldName}. Please enter integers separated by spaces or commas.`
          );
        }
        return Number(token);
      });
    } else {
      throw new Error(`${fieldName} must be a list of integers or a delimited string.`);
    }

    if (values.length > maxLength) {
      throw new Error(`${fieldName} cannot exceed ${maxLength} items (got ${values.length}).`);
    }
    for (const value of values) {
      if (value < min) {
        throw new Error(`${fieldName} contains ${value}, which is below the minimum allowed value (${min}).`);
      }
      if (value > max) {
        throw new Error(`${fieldName} contains ${value}, which exceeds the maximum allowed value (${max}).`);
      }
    }
    return values;
  }

  function ratio(value, total, digits) {
    return total ? Number((value / total).toFixed(digits)) : 0;
  }

  function buildPageResult(algorithm, references, frames, steps, faults, hits) {
    const total = references.length;
    const hitRatio = ratio(hits, total, 4);
    const faultRatio = ratio(faults, total, 4);
    return {
      algorithm,
      num_frames: frames,
      total_references: total,
      total_faults: faults,
      total_hits: hits,
      hit_ratio: hitRatio,
      fault_ratio: faultRatio,
      hit_percentage: Number((hitRatio * 100).toFixed(2)),
      fault_percentage: Number((faultRatio * 100).toFixed(2)),
      steps,
    };
  }

  function simulateFifo(references, frameCount) {
    const frames = Array(frameCount).fill(null);
    const steps = [];
    let nextSlot = 0;
    let faults = 0;
    let hits = 0;

    references.forEach((page, index) => {
      const existingSlot = frames.indexOf(page);
      if (existingSlot !== -1) {
        hits += 1;
        steps.push({
          step: index + 1,
          page,
          frames: [...frames],
          status: "HIT",
          replaced_page: null,
          target_slot: existingSlot,
        });
        return;
      }

      faults += 1;
      let slot = frames.indexOf(null);
      let replacedPage = null;
      if (slot === -1) {
        slot = nextSlot;
        replacedPage = frames[slot];
        nextSlot = (nextSlot + 1) % frameCount;
      }
      frames[slot] = page;
      steps.push({
        step: index + 1,
        page,
        frames: [...frames],
        status: "FAULT",
        replaced_page: replacedPage,
        target_slot: slot,
      });
    });

    return buildPageResult("FIFO", references, frameCount, steps, faults, hits);
  }

  function simulateLru(references, frameCount) {
    const frames = Array(frameCount).fill(null);
    const lastUsed = Array(frameCount).fill(-1);
    const steps = [];
    let faults = 0;
    let hits = 0;

    references.forEach((page, index) => {
      const existingSlot = frames.indexOf(page);
      if (existingSlot !== -1) {
        hits += 1;
        lastUsed[existingSlot] = index;
        steps.push({
          step: index + 1,
          page,
          frames: [...frames],
          status: "HIT",
          replaced_page: null,
          target_slot: existingSlot,
        });
        return;
      }

      faults += 1;
      let slot = frames.indexOf(null);
      let replacedPage = null;
      if (slot === -1) {
        slot = lastUsed.indexOf(Math.min(...lastUsed));
        replacedPage = frames[slot];
      }
      frames[slot] = page;
      lastUsed[slot] = index;
      steps.push({
        step: index + 1,
        page,
        frames: [...frames],
        status: "FAULT",
        replaced_page: replacedPage,
        target_slot: slot,
      });
    });

    return buildPageResult("LRU", references, frameCount, steps, faults, hits);
  }

  function simulateOptimal(references, frameCount) {
    const frames = Array(frameCount).fill(null);
    const loadedAt = Array(frameCount).fill(-1);
    const steps = [];
    let faults = 0;
    let hits = 0;

    references.forEach((page, index) => {
      const existingSlot = frames.indexOf(page);
      if (existingSlot !== -1) {
        hits += 1;
        steps.push({
          step: index + 1,
          page,
          frames: [...frames],
          status: "HIT",
          replaced_page: null,
          target_slot: existingSlot,
        });
        return;
      }

      faults += 1;
      let slot = frames.indexOf(null);
      let replacedPage = null;
      if (slot === -1) {
        let farthestNextUse = -1;
        let earliestLoad = Infinity;
        for (let frameSlot = 0; frameSlot < frameCount; frameSlot += 1) {
          const nextUse = references.indexOf(frames[frameSlot], index + 1);
          const nextIndex = nextUse === -1 ? Infinity : nextUse;
          if (
            nextIndex > farthestNextUse ||
            (nextIndex === farthestNextUse && loadedAt[frameSlot] < earliestLoad)
          ) {
            slot = frameSlot;
            farthestNextUse = nextIndex;
            earliestLoad = loadedAt[frameSlot];
          }
        }
        replacedPage = frames[slot];
      }
      frames[slot] = page;
      loadedAt[slot] = index;
      steps.push({
        step: index + 1,
        page,
        frames: [...frames],
        status: "FAULT",
        replaced_page: replacedPage,
        target_slot: slot,
      });
    });

    return buildPageResult("Optimal", references, frameCount, steps, faults, hits);
  }

  function buildPageSummary(results, sweep, frameCount) {
    const faultCounts = Object.fromEntries(
      Object.entries(results).map(([name, result]) => [name, result.total_faults])
    );
    const minFaults = Math.min(...Object.values(faultCounts));
    const bestAlgorithms = Object.keys(faultCounts).filter((name) => faultCounts[name] === minFaults);
    const [fifoFaults, lruFaults, optimalFaults] = [
      faultCounts.FIFO,
      faultCounts.LRU,
      faultCounts.Optimal,
    ];
    const headline =
      bestAlgorithms.length === 1
        ? `${bestAlgorithms[0]} performed best with ${minFaults} page faults at ${frameCount} frames.`
        : `${bestAlgorithms.join(" and ")} tied for fewest page faults (${minFaults}) at ${frameCount} frames.`;

    const reasons = [];
    if (optimalFaults <= lruFaults && optimalFaults <= fifoFaults) {
      reasons.push(
        `Optimal establishes the theoretical minimum (${optimalFaults} faults) by looking ahead and evicting the page needed farthest in the future.`
      );
    }
    if (lruFaults < fifoFaults) {
      reasons.push(
        `Among practical online algorithms, LRU (${lruFaults} faults) outperformed FIFO (${fifoFaults} faults) by retaining recently referenced pages (exploiting temporal locality).`
      );
    } else if (lruFaults === fifoFaults) {
      reasons.push(
        `LRU and FIFO produced equal faults (${lruFaults}) on this workload because eviction order matched recent usage.`
      );
    } else {
      reasons.push(
        `FIFO (${fifoFaults} faults) slightly outperformed LRU (${lruFaults} faults) on this specific access pattern because older pages happened to be reused less soon.`
      );
    }
    if (sweep.belady_detected) {
      const transition = sweep.belady_transitions[0];
      reasons.push(
        `Belady's Anomaly detected in FIFO: increasing frames from ${transition.from_frames} to ${transition.to_frames} increased faults from ${transition.from_faults} to ${transition.to_faults}.`
      );
    }
    return {
      best_algorithms: bestAlgorithms,
      min_faults: minFaults,
      headline,
      explanation: reasons.join(" "),
    };
  }

  function comparePageAlgorithms(rawReferences, rawFrameCount) {
    const references = parseIntegerSequence(rawReferences, "Reference string", 0, 999, 200);
    const frameCount = parseIntParam(rawFrameCount, "Number of frames", 1, 12);
    const results = Object.fromEntries(
      Object.entries(PAGE_ALGORITHMS).map(([name, simulate]) => [
        name,
        simulate(references, frameCount),
      ])
    );
    const frameCounts = Array.from({ length: 8 }, (_, index) => index + 1);
    const faults = Object.fromEntries(
      Object.keys(PAGE_ALGORITHMS).map((name) => [
        name,
        frameCounts.map((count) => PAGE_ALGORITHMS[name](references, count).total_faults),
      ])
    );
    const beladyTransitions = [];
    for (let index = 0; index < frameCounts.length - 1; index += 1) {
      if (faults.FIFO[index + 1] > faults.FIFO[index]) {
        beladyTransitions.push({
          from_frames: frameCounts[index],
          to_frames: frameCounts[index + 1],
          from_faults: faults.FIFO[index],
          to_faults: faults.FIFO[index + 1],
        });
      }
    }
    const frameSweep = {
      frame_counts: frameCounts,
      faults,
      belady_detected: beladyTransitions.length > 0,
      belady_transitions: beladyTransitions,
    };
    return {
      reference_string: references,
      num_frames: frameCount,
      results,
      frame_sweep: frameSweep,
      summary: buildPageSummary(results, frameSweep, frameCount),
    };
  }

  function buildDiskResult(algorithm, initialHead, maxCylinder, requestQueue, visits, direction) {
    let current = initialHead;
    let cumulativeSeek = 0;
    const headPath = [initialHead];
    const servicingSequence = [];
    const steps = visits.map(([target, isBoundary], index) => {
      const distance = Math.abs(target - current);
      cumulativeSeek += distance;
      headPath.push(target);
      if (!isBoundary) servicingSequence.push(target);
      const step = {
        step: index + 1,
        current_position: current,
        next_position: target,
        movement_distance: distance,
        cumulative_seek: cumulativeSeek,
        is_boundary: isBoundary,
      };
      current = target;
      return step;
    });
    const result = {
      algorithm,
      initial_head: initialHead,
      max_cylinder: maxCylinder,
      request_count: requestQueue.length,
      servicing_sequence: servicingSequence,
      head_path: headPath,
      total_seek_distance: cumulativeSeek,
      average_seek_distance: requestQueue.length
        ? Number((cumulativeSeek / requestQueue.length).toFixed(2))
        : 0,
      steps,
    };
    if (direction !== undefined) result.direction = direction;
    return result;
  }

  function simulateFcfs(requestQueue, initialHead, maxCylinder) {
    return buildDiskResult(
      "FCFS",
      initialHead,
      maxCylinder,
      requestQueue,
      requestQueue.map((request) => [request, false])
    );
  }

  function simulateSstf(requestQueue, initialHead, maxCylinder) {
    const pending = [...requestQueue];
    const visits = [];
    let current = initialHead;
    while (pending.length) {
      let closestIndex = 0;
      for (let index = 1; index < pending.length; index += 1) {
        if (Math.abs(pending[index] - current) < Math.abs(pending[closestIndex] - current)) {
          closestIndex = index;
        }
      }
      const next = pending.splice(closestIndex, 1)[0];
      visits.push([next, false]);
      current = next;
    }
    return buildDiskResult("SSTF", initialHead, maxCylinder, requestQueue, visits);
  }

  function simulateScan(requestQueue, initialHead, maxCylinder, direction) {
    const visits = [];
    if (direction === "up") {
      const upRequests = requestQueue.filter((request) => request >= initialHead).sort((a, b) => a - b);
      const downRequests = requestQueue.filter((request) => request < initialHead).sort((a, b) => b - a);
      upRequests.forEach((request) => visits.push([request, false]));
      if (downRequests.length) {
        if (!upRequests.length || upRequests[upRequests.length - 1] !== maxCylinder) {
          visits.push([maxCylinder, true]);
        }
        downRequests.forEach((request) => visits.push([request, false]));
      }
    } else {
      const downRequests = requestQueue.filter((request) => request <= initialHead).sort((a, b) => b - a);
      const upRequests = requestQueue.filter((request) => request > initialHead).sort((a, b) => a - b);
      downRequests.forEach((request) => visits.push([request, false]));
      if (upRequests.length) {
        if (!downRequests.length || downRequests[downRequests.length - 1] !== 0) {
          visits.push([0, true]);
        }
        upRequests.forEach((request) => visits.push([request, false]));
      }
    }
    return buildDiskResult("SCAN", initialHead, maxCylinder, requestQueue, visits, direction);
  }

  function buildDiskSummary(results, direction) {
    const seeks = Object.fromEntries(
      Object.entries(results).map(([name, result]) => [name, result.total_seek_distance])
    );
    const minSeek = Math.min(...Object.values(seeks));
    const bestAlgorithms = Object.keys(seeks).filter((name) => seeks[name] === minSeek);
    const [fcfsSeek, sstfSeek, scanSeek] = [seeks.FCFS, seeks.SSTF, seeks.SCAN];
    const headline =
      bestAlgorithms.length === 1
        ? `${bestAlgorithms[0]} achieved the lowest total seek distance (${minSeek} cylinders).`
        : `${bestAlgorithms.join(" and ")} tied with the lowest total seek distance (${minSeek} cylinders).`;

    const reasons = [];
    if (sstfSeek <= scanSeek && sstfSeek <= fcfsSeek) {
      reasons.push(
        `SSTF minimized head travel (${sstfSeek} cylinders) by greedily selecting the nearest pending track at every step.`
      );
    }
    if (scanSeek < fcfsSeek) {
      reasons.push(
        `SCAN (${scanSeek} cylinders, initially moving ${direction}) significantly beat FCFS (${fcfsSeek} cylinders) by servicing requests in a single elevator sweep instead of jumping back and forth.`
      );
    } else if (scanSeek === fcfsSeek) {
      reasons.push(
        `SCAN and FCFS yielded the same seek distance (${scanSeek} cylinders) for this queue ordering.`
      );
    } else {
      reasons.push(
        `FCFS (${fcfsSeek} cylinders) beat SCAN (${scanSeek} cylinders) here because the arrival order already aligned closely with head movement while SCAN traveled to the boundary.`
      );
    }
    if (fcfsSeek > minSeek && fcfsSeek > 0) {
      const improvement = Number((((fcfsSeek - minSeek) / fcfsSeek) * 100).toFixed(1));
      reasons.push(`Compared to FCFS, the best algorithm reduced total head movement by ${improvement}%.`);
    }
    return {
      best_algorithms: bestAlgorithms,
      min_seek_distance: minSeek,
      headline,
      explanation: reasons.join(" "),
    };
  }

  function compareDiskAlgorithms(rawQueue, rawInitialHead, rawMaxCylinder, rawDirection) {
    const maxCylinder = parseIntParam(rawMaxCylinder, "Maximum cylinder", 10, 9999);
    const initialHead = parseIntParam(rawInitialHead, "Initial head position", 0, maxCylinder);
    const requestQueue = parseIntegerSequence(rawQueue, "Disk request queue", 0, maxCylinder, 100);
    const direction = typeof rawDirection === "string" ? rawDirection.trim().toLowerCase() : "";
    if (direction !== "up" && direction !== "down") {
      throw new Error("SCAN direction must be 'up' (toward max cylinder) or 'down' (toward 0).");
    }
    const results = {
      FCFS: simulateFcfs(requestQueue, initialHead, maxCylinder),
      SSTF: simulateSstf(requestQueue, initialHead, maxCylinder),
      SCAN: simulateScan(requestQueue, initialHead, maxCylinder, direction),
    };
    return {
      request_queue: requestQueue,
      initial_head: initialHead,
      max_cylinder: maxCylinder,
      direction,
      results,
      summary: buildDiskSummary(results, direction),
    };
  }

  function parseOptionalSeed(value) {
    if (value === null || value === undefined || (typeof value === "string" && !value.trim())) {
      return null;
    }
    try {
      return parseInteger(value, "Seed");
    } catch {
      throw new Error("Seed must be an integer or left blank.");
    }
  }

  function randomSeed() {
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const value = new Uint32Array(1);
      window.crypto.getRandomValues(value);
      return (value[0] % 999999) + 1;
    }
    return Math.floor(Math.random() * 999999) + 1;
  }

  function createRandom(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generatePageReference(options = {}) {
    const length = parseIntParam(options.length === undefined ? 20 : options.length, "Reference length", 1, 200);
    const pageRange = parseIntParam(options.page_range === undefined ? 10 : options.page_range, "Page range", 1, 50);
    const locality = parseIntParam(options.locality === undefined ? 70 : options.locality, "Locality percentage", 0, 100);
    const seed = parseOptionalSeed(options.seed) ?? randomSeed();
    const random = createRandom(seed);
    const workingSetSize = Math.min(
      pageRange,
      Math.max(2, Math.min(4, pageRange >= 4 ? Math.floor(pageRange / 2) : pageRange))
    );
    let center = Math.floor(random() * pageRange);
    let workingSet = Array.from({ length: workingSetSize }, (_, offset) => (center + offset) % pageRange);
    const references = [];
    const shiftInterval = Math.max(4, Math.floor(length / 4));

    for (let step = 0; step < length; step += 1) {
      if (step > 0 && step % shiftInterval === 0 && pageRange > workingSetSize) {
        center = Math.floor(random() * pageRange);
        workingSet = Array.from(
          { length: workingSetSize },
          (_, offset) => (center + offset) % pageRange
        );
      }
      const page =
        random() * 100 < locality
          ? workingSet[Math.floor(random() * workingSet.length)]
          : Math.floor(random() * pageRange);
      references.push(page);
    }

    return { reference_string: references, seed, length, page_range: pageRange, locality };
  }

  function generateDiskQueue(options = {}) {
    const length = parseIntParam(options.length === undefined ? 10 : options.length, "Queue length", 1, 100);
    const maxCylinder = parseIntParam(
      options.max_cylinder === undefined ? 199 : options.max_cylinder,
      "Maximum cylinder",
      10,
      9999
    );
    const seed = parseOptionalSeed(options.seed) ?? randomSeed();
    const initialHead =
      options.initial_head === null || options.initial_head === undefined || options.initial_head === ""
        ? null
        : parseIntParam(options.initial_head, "Initial head position", 0, maxCylinder);
    const random = createRandom(seed);
    const requestQueue = Array.from(
      { length },
      () => Math.floor(random() * (maxCylinder + 1))
    );
    const head = initialHead === null
      ? Math.floor(random() * (maxCylinder + 1))
      : initialHead;
    return {
      request_queue: requestQueue,
      initial_head: head,
      max_cylinder: maxCylinder,
      length,
      seed,
    };
  }

  window.OSSimulator = Object.freeze({
    comparePageAlgorithms,
    compareDiskAlgorithms,
    generatePageReference,
    generateDiskQueue,
  });
})();
