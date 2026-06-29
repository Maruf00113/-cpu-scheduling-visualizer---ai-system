import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import https from 'https';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

const DB_FILE = path.join(__dirname, 'scheduler.db');

// --- DATABASE SIMULATOR (SQLite representation) ---
function initDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ simulations: [] }, null, 2));
  }
}

function saveSimulation(inputs, results) {
  try {
    initDB();
    const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    const newRecord = {
      id: 'sim_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      inputs,
      results
    };
    data.simulations.unshift(newRecord); // Add to beginning of array
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
    return newRecord;
  } catch (err) {
    console.error('Error saving simulation:', err);
    return null;
  }
}

function getSimulations() {
  try {
    initDB();
    const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    return data.simulations || [];
  } catch (err) {
    console.error('Error fetching simulations:', err);
    return [];
  }
}

// --- ALGORITHMS FROM SCRATCH ---

// FCFS
function runFCFS(processes) {
  const sorted = [...processes].sort((a, b) => a.arrivalTime - b.arrivalTime);
  const gantt = [];
  const timeline = [];
  const metrics = {};
  
  processes.forEach(p => {
    metrics[p.id] = {
      pid: p.id,
      burstTime: p.burstTime,
      arrivalTime: p.arrivalTime,
      priority: p.priority,
      completionTime: 0,
      waitingTime: 0,
      turnaroundTime: 0,
      responseTime: -1
    };
  });

  let time = 0;
  let runningProcess = null;
  const readyQueue = [];
  const completed = new Set();
  const remaining = {};
  processes.forEach(p => { remaining[p.id] = p.burstTime; });

  // Find max end time to simulate
  const totalBurst = processes.reduce((acc, p) => acc + p.burstTime, 0);
  const maxArrival = Math.max(...processes.map(p => p.arrivalTime), 0);
  const maxTime = totalBurst + maxArrival + 10; // safety margin

  for (let t = 0; t <= maxTime; t++) {
    // 1. Add arrived processes to ready queue (if not yet completed/ready/running)
    processes.forEach(p => {
      if (p.arrivalTime === t && !completed.has(p.id) && !readyQueue.includes(p.id) && (!runningProcess || runningProcess.id !== p.id)) {
        readyQueue.push(p.id);
      }
    });

    // 2. Allocate CPU if idle
    if (!runningProcess && readyQueue.length > 0) {
      const pid = readyQueue.shift();
      runningProcess = sorted.find(p => p.id === pid);
      if (metrics[pid].responseTime === -1) {
        metrics[pid].responseTime = t - metrics[pid].arrivalTime;
      }
    }

    // Capture state
    timeline.push({
      tick: t,
      runningId: runningProcess ? runningProcess.id : "IDLE",
      readyQueue: [...readyQueue],
      processStates: processes.reduce((acc, p) => {
        let status = "NOT_ARRIVED";
        if (completed.has(p.id)) {
          status = "COMPLETED";
        } else if (runningProcess && runningProcess.id === p.id) {
          status = "RUNNING";
        } else if (readyQueue.includes(p.id)) {
          status = "READY";
        } else if (t > p.arrivalTime) {
          status = "READY"; // if arrived and waiting
        }
        acc[p.id] = {
          pid: p.id,
          status,
          remainingTime: remaining[p.id],
          waitingTime: status === "READY" ? (metrics[p.id].waitingTime + 1) : metrics[p.id].waitingTime,
          turnaroundTime: (status === "READY" || status === "RUNNING") ? (metrics[p.id].turnaroundTime + 1) : metrics[p.id].turnaroundTime,
          responseTime: metrics[p.id].responseTime === -1 ? null : metrics[p.id].responseTime
        };
        // Update accumulated stats
        if (status === "READY") metrics[p.id].waitingTime++;
        if (status === "READY" || status === "RUNNING") metrics[p.id].turnaroundTime++;
        return acc;
      }, {})
    });

    // 3. Process execution tick
    if (runningProcess) {
      if (gantt.length === 0 || gantt[gantt.length - 1].pid !== runningProcess.id) {
        gantt.push({ pid: runningProcess.id, start: t, end: t + 1 });
      } else {
        gantt[gantt.length - 1].end = t + 1;
      }

      remaining[runningProcess.id]--;

      if (remaining[runningProcess.id] === 0) {
        completed.add(runningProcess.id);
        metrics[runningProcess.id].completionTime = t + 1;
        runningProcess = null;
      }
    } else {
      if (gantt.length > 0 && gantt[gantt.length - 1].pid === "IDLE") {
        gantt[gantt.length - 1].end = t + 1;
      } else {
        gantt.push({ pid: "IDLE", start: t, end: t + 1 });
      }
    }

    if (completed.size === processes.length) {
      // Capture one final state for visual completeness
      timeline.push({
        tick: t + 1,
        runningId: "IDLE",
        readyQueue: [],
        processStates: processes.reduce((acc, p) => {
          acc[p.id] = {
            pid: p.id,
            status: "COMPLETED",
            remainingTime: 0,
            waitingTime: metrics[p.id].waitingTime,
            turnaroundTime: metrics[p.id].turnaroundTime,
            responseTime: metrics[p.id].responseTime
          };
          return acc;
        }, {})
      });
      break;
    }
  }

  // Finalize metrics
  const processMetrics = processes.map(p => {
    const m = metrics[p.id];
    m.turnaroundTime = m.completionTime - m.arrivalTime;
    m.waitingTime = m.turnaroundTime - m.burstTime;
    if (m.waitingTime < 0) m.waitingTime = 0;
    return m;
  });

  const totalTime = timeline[timeline.length - 1].tick;
  const idleTime = gantt.reduce((acc, g) => g.pid === "IDLE" ? acc + (g.end - g.start) : acc, 0);

  const summary = {
    avgWaitingTime: processMetrics.reduce((acc, m) => acc + m.waitingTime, 0) / processes.length,
    avgTurnaroundTime: processMetrics.reduce((acc, m) => acc + m.turnaroundTime, 0) / processes.length,
    avgResponseTime: processMetrics.reduce((acc, m) => acc + m.responseTime, 0) / processes.length,
    throughput: processes.length / (totalTime || 1),
    cpuUtilization: ((totalTime - idleTime) / (totalTime || 1)) * 100,
    totalTime
  };

  return { algorithmId: 'fcfs', algorithmName: 'First-Come, First-Served (FCFS)', gantt, timeline, processMetrics, summary };
}

// SJF (Non-preemptive)
function runSJF(processes) {
  const gantt = [];
  const timeline = [];
  const metrics = {};
  
  processes.forEach(p => {
    metrics[p.id] = {
      pid: p.id,
      burstTime: p.burstTime,
      arrivalTime: p.arrivalTime,
      priority: p.priority,
      completionTime: 0,
      waitingTime: 0,
      turnaroundTime: 0,
      responseTime: -1
    };
  });

  let time = 0;
  let runningProcess = null;
  const readyQueue = [];
  const completed = new Set();
  const remaining = {};
  processes.forEach(p => { remaining[p.id] = p.burstTime; });

  const totalBurst = processes.reduce((acc, p) => acc + p.burstTime, 0);
  const maxArrival = Math.max(...processes.map(p => p.arrivalTime), 0);
  const maxTime = totalBurst + maxArrival + 10;

  for (let t = 0; t <= maxTime; t++) {
    // Add newly arrived processes to readyQueue
    processes.forEach(p => {
      if (p.arrivalTime === t && !completed.has(p.id) && !readyQueue.includes(p.id) && (!runningProcess || runningProcess.id !== p.id)) {
        readyQueue.push(p.id);
      }
    });

    // Allocate CPU if idle: Sort ready queue by burstTime, then arrivalTime
    if (!runningProcess && readyQueue.length > 0) {
      readyQueue.sort((a, b) => {
        const pa = processes.find(p => p.id === a);
        const pb = processes.find(p => p.id === b);
        if (pa.burstTime !== pb.burstTime) return pa.burstTime - pb.burstTime;
        return pa.arrivalTime - pb.arrivalTime;
      });
      const pid = readyQueue.shift();
      runningProcess = processes.find(p => p.id === pid);
      if (metrics[pid].responseTime === -1) {
        metrics[pid].responseTime = t - metrics[pid].arrivalTime;
      }
    }

    // Capture state
    timeline.push({
      tick: t,
      runningId: runningProcess ? runningProcess.id : "IDLE",
      readyQueue: [...readyQueue],
      processStates: processes.reduce((acc, p) => {
        let status = "NOT_ARRIVED";
        if (completed.has(p.id)) {
          status = "COMPLETED";
        } else if (runningProcess && runningProcess.id === p.id) {
          status = "RUNNING";
        } else if (readyQueue.includes(p.id)) {
          status = "READY";
        } else if (t > p.arrivalTime) {
          status = "READY";
        }
        acc[p.id] = {
          pid: p.id,
          status,
          remainingTime: remaining[p.id],
          waitingTime: status === "READY" ? (metrics[p.id].waitingTime + 1) : metrics[p.id].waitingTime,
          turnaroundTime: (status === "READY" || status === "RUNNING") ? (metrics[p.id].turnaroundTime + 1) : metrics[p.id].turnaroundTime,
          responseTime: metrics[p.id].responseTime === -1 ? null : metrics[p.id].responseTime
        };
        if (status === "READY") metrics[p.id].waitingTime++;
        if (status === "READY" || status === "RUNNING") metrics[p.id].turnaroundTime++;
        return acc;
      }, {})
    });

    // Process tick
    if (runningProcess) {
      if (gantt.length === 0 || gantt[gantt.length - 1].pid !== runningProcess.id) {
        gantt.push({ pid: runningProcess.id, start: t, end: t + 1 });
      } else {
        gantt[gantt.length - 1].end = t + 1;
      }

      remaining[runningProcess.id]--;

      if (remaining[runningProcess.id] === 0) {
        completed.add(runningProcess.id);
        metrics[runningProcess.id].completionTime = t + 1;
        runningProcess = null;
      }
    } else {
      if (gantt.length > 0 && gantt[gantt.length - 1].pid === "IDLE") {
        gantt[gantt.length - 1].end = t + 1;
      } else {
        gantt.push({ pid: "IDLE", start: t, end: t + 1 });
      }
    }

    if (completed.size === processes.length) {
      timeline.push({
        tick: t + 1,
        runningId: "IDLE",
        readyQueue: [],
        processStates: processes.reduce((acc, p) => {
          acc[p.id] = {
            pid: p.id,
            status: "COMPLETED",
            remainingTime: 0,
            waitingTime: metrics[p.id].waitingTime,
            turnaroundTime: metrics[p.id].turnaroundTime,
            responseTime: metrics[p.id].responseTime
          };
          return acc;
        }, {})
      });
      break;
    }
  }

  const processMetrics = processes.map(p => {
    const m = metrics[p.id];
    m.turnaroundTime = m.completionTime - m.arrivalTime;
    m.waitingTime = m.turnaroundTime - m.burstTime;
    if (m.waitingTime < 0) m.waitingTime = 0;
    return m;
  });

  const totalTime = timeline[timeline.length - 1].tick;
  const idleTime = gantt.reduce((acc, g) => g.pid === "IDLE" ? acc + (g.end - g.start) : acc, 0);

  const summary = {
    avgWaitingTime: processMetrics.reduce((acc, m) => acc + m.waitingTime, 0) / processes.length,
    avgTurnaroundTime: processMetrics.reduce((acc, m) => acc + m.turnaroundTime, 0) / processes.length,
    avgResponseTime: processMetrics.reduce((acc, m) => acc + m.responseTime, 0) / processes.length,
    throughput: processes.length / (totalTime || 1),
    cpuUtilization: ((totalTime - idleTime) / (totalTime || 1)) * 100,
    totalTime
  };

  return { algorithmId: 'sjf', algorithmName: 'Shortest Job First (SJF)', gantt, timeline, processMetrics, summary };
}

// SRTF (Preemptive SJF)
function runSRTF(processes) {
  const gantt = [];
  const timeline = [];
  const metrics = {};
  
  processes.forEach(p => {
    metrics[p.id] = {
      pid: p.id,
      burstTime: p.burstTime,
      arrivalTime: p.arrivalTime,
      priority: p.priority,
      completionTime: 0,
      waitingTime: 0,
      turnaroundTime: 0,
      responseTime: -1
    };
  });

  let runningProcess = null;
  const readyQueue = [];
  const completed = new Set();
  const remaining = {};
  processes.forEach(p => { remaining[p.id] = p.burstTime; });

  const totalBurst = processes.reduce((acc, p) => acc + p.burstTime, 0);
  const maxArrival = Math.max(...processes.map(p => p.arrivalTime), 0);
  const maxTime = totalBurst + maxArrival + 10;

  for (let t = 0; t <= maxTime; t++) {
    // 1. Add arrived processes to ready queue
    processes.forEach(p => {
      if (p.arrivalTime === t && !completed.has(p.id) && !readyQueue.includes(p.id) && (!runningProcess || runningProcess.id !== p.id)) {
        readyQueue.push(p.id);
      }
    });

    // 2. Preemptive check at every tick:
    // Gather all candidate processes (readyQueue + currently running process)
    const candidates = [...readyQueue];
    if (runningProcess) candidates.push(runningProcess.id);

    if (candidates.length > 0) {
      // Find candidate with shortest remaining time
      candidates.sort((a, b) => {
        const remA = remaining[a];
        const remB = remaining[b];
        if (remA !== remB) return remA - remB;
        // Tie breaker: arrival time
        const pa = processes.find(p => p.id === a);
        const pb = processes.find(p => p.id === b);
        return pa.arrivalTime - pb.arrivalTime;
      });

      const bestPid = candidates[0];
      
      // If we preempted the running process, push it back to the readyQueue
      if (runningProcess && runningProcess.id !== bestPid) {
        readyQueue.push(runningProcess.id);
        runningProcess = null;
      }

      // If CPU is idle or just preempted
      if (!runningProcess) {
        runningProcess = processes.find(p => p.id === bestPid);
        const idx = readyQueue.indexOf(bestPid);
        if (idx !== -1) readyQueue.splice(idx, 1);
        
        if (metrics[bestPid].responseTime === -1) {
          metrics[bestPid].responseTime = t - metrics[bestPid].arrivalTime;
        }
      }
    }

    // Capture state
    timeline.push({
      tick: t,
      runningId: runningProcess ? runningProcess.id : "IDLE",
      readyQueue: [...readyQueue],
      processStates: processes.reduce((acc, p) => {
        let status = "NOT_ARRIVED";
        if (completed.has(p.id)) {
          status = "COMPLETED";
        } else if (runningProcess && runningProcess.id === p.id) {
          status = "RUNNING";
        } else if (readyQueue.includes(p.id)) {
          status = "READY";
        } else if (t > p.arrivalTime) {
          status = "READY";
        }
        acc[p.id] = {
          pid: p.id,
          status,
          remainingTime: remaining[p.id],
          waitingTime: status === "READY" ? (metrics[p.id].waitingTime + 1) : metrics[p.id].waitingTime,
          turnaroundTime: (status === "READY" || status === "RUNNING") ? (metrics[p.id].turnaroundTime + 1) : metrics[p.id].turnaroundTime,
          responseTime: metrics[p.id].responseTime === -1 ? null : metrics[p.id].responseTime
        };
        if (status === "READY") metrics[p.id].waitingTime++;
        if (status === "READY" || status === "RUNNING") metrics[p.id].turnaroundTime++;
        return acc;
      }, {})
    });

    // Process tick
    if (runningProcess) {
      if (gantt.length === 0 || gantt[gantt.length - 1].pid !== runningProcess.id) {
        gantt.push({ pid: runningProcess.id, start: t, end: t + 1 });
      } else {
        gantt[gantt.length - 1].end = t + 1;
      }

      remaining[runningProcess.id]--;

      if (remaining[runningProcess.id] === 0) {
        completed.add(runningProcess.id);
        metrics[runningProcess.id].completionTime = t + 1;
        runningProcess = null;
      }
    } else {
      if (gantt.length > 0 && gantt[gantt.length - 1].pid === "IDLE") {
        gantt[gantt.length - 1].end = t + 1;
      } else {
        gantt.push({ pid: "IDLE", start: t, end: t + 1 });
      }
    }

    if (completed.size === processes.length) {
      timeline.push({
        tick: t + 1,
        runningId: "IDLE",
        readyQueue: [],
        processStates: processes.reduce((acc, p) => {
          acc[p.id] = {
            pid: p.id,
            status: "COMPLETED",
            remainingTime: 0,
            waitingTime: metrics[p.id].waitingTime,
            turnaroundTime: metrics[p.id].turnaroundTime,
            responseTime: metrics[p.id].responseTime
          };
          return acc;
        }, {})
      });
      break;
    }
  }

  const processMetrics = processes.map(p => {
    const m = metrics[p.id];
    m.turnaroundTime = m.completionTime - m.arrivalTime;
    m.waitingTime = m.turnaroundTime - m.burstTime;
    if (m.waitingTime < 0) m.waitingTime = 0;
    return m;
  });

  const totalTime = timeline[timeline.length - 1].tick;
  const idleTime = gantt.reduce((acc, g) => g.pid === "IDLE" ? acc + (g.end - g.start) : acc, 0);

  const summary = {
    avgWaitingTime: processMetrics.reduce((acc, m) => acc + m.waitingTime, 0) / processes.length,
    avgTurnaroundTime: processMetrics.reduce((acc, m) => acc + m.turnaroundTime, 0) / processes.length,
    avgResponseTime: processMetrics.reduce((acc, m) => acc + m.responseTime, 0) / processes.length,
    throughput: processes.length / (totalTime || 1),
    cpuUtilization: ((totalTime - idleTime) / (totalTime || 1)) * 100,
    totalTime
  };

  return { algorithmId: 'srtf', algorithmName: 'Shortest Remaining Time First (SRTF)', gantt, timeline, processMetrics, summary };
}

// Round Robin (RR)
function runRR(processes, timeQuantum = 2) {
  const gantt = [];
  const timeline = [];
  const metrics = {};
  
  processes.forEach(p => {
    metrics[p.id] = {
      pid: p.id,
      burstTime: p.burstTime,
      arrivalTime: p.arrivalTime,
      priority: p.priority,
      completionTime: 0,
      waitingTime: 0,
      turnaroundTime: 0,
      responseTime: -1
    };
  });

  let runningProcess = null;
  let currentQuantumRemaining = 0;
  let readyQueue = [];
  const completed = new Set();
  const remaining = {};
  processes.forEach(p => { remaining[p.id] = p.burstTime; });

  const totalBurst = processes.reduce((acc, p) => acc + p.burstTime, 0);
  const maxArrival = Math.max(...processes.map(p => p.arrivalTime), 0);
  const maxTime = totalBurst + maxArrival + 30; // buffer for context switching representation

  // Helper to get non-completed processes arrived up to t
  const getNewArrivals = (t) => {
    return processes
      .filter(p => p.arrivalTime === t && !completed.has(p.id) && !readyQueue.includes(p.id) && (!runningProcess || runningProcess.id !== p.id))
      .map(p => p.id);
  };

  for (let t = 0; t <= maxTime; t++) {
    // 1. Gather brand new arrivals at tick t
    const newArrivals = getNewArrivals(t);

    // 2. Quantum check / preemption handling from the PREVIOUS tick
    let mustRequeueRunning = false;
    if (runningProcess && currentQuantumRemaining === 0) {
      mustRequeueRunning = true;
    }

    // Insert new arrivals first, then the preempted process (re-queue) to match OS textbook standard Round Robin
    newArrivals.forEach(pid => {
      if (!readyQueue.includes(pid)) readyQueue.push(pid);
    });

    if (mustRequeueRunning) {
      readyQueue.push(runningProcess.id);
      runningProcess = null;
    }

    // 3. Allocate CPU if idle
    if (!runningProcess && readyQueue.length > 0) {
      const pid = readyQueue.shift();
      runningProcess = processes.find(p => p.id === pid);
      currentQuantumRemaining = Math.min(timeQuantum, remaining[pid]);
      if (metrics[pid].responseTime === -1) {
        metrics[pid].responseTime = t - metrics[pid].arrivalTime;
      }
    }

    // Capture state
    timeline.push({
      tick: t,
      runningId: runningProcess ? runningProcess.id : "IDLE",
      readyQueue: [...readyQueue],
      processStates: processes.reduce((acc, p) => {
        let status = "NOT_ARRIVED";
        if (completed.has(p.id)) {
          status = "COMPLETED";
        } else if (runningProcess && runningProcess.id === p.id) {
          status = "RUNNING";
        } else if (readyQueue.includes(p.id)) {
          status = "READY";
        } else if (t > p.arrivalTime) {
          status = "READY";
        }
        acc[p.id] = {
          pid: p.id,
          status,
          remainingTime: remaining[p.id],
          waitingTime: status === "READY" ? (metrics[p.id].waitingTime + 1) : metrics[p.id].waitingTime,
          turnaroundTime: (status === "READY" || status === "RUNNING") ? (metrics[p.id].turnaroundTime + 1) : metrics[p.id].turnaroundTime,
          responseTime: metrics[p.id].responseTime === -1 ? null : metrics[p.id].responseTime
        };
        if (status === "READY") metrics[p.id].waitingTime++;
        if (status === "READY" || status === "RUNNING") metrics[p.id].turnaroundTime++;
        return acc;
      }, {})
    });

    // 4. Process execution tick
    if (runningProcess) {
      if (gantt.length === 0 || gantt[gantt.length - 1].pid !== runningProcess.id) {
        gantt.push({ pid: runningProcess.id, start: t, end: t + 1 });
      } else {
        gantt[gantt.length - 1].end = t + 1;
      }

      remaining[runningProcess.id]--;
      currentQuantumRemaining--;

      if (remaining[runningProcess.id] === 0) {
        completed.add(runningProcess.id);
        metrics[runningProcess.id].completionTime = t + 1;
        runningProcess = null;
        currentQuantumRemaining = 0;
      }
    } else {
      if (gantt.length > 0 && gantt[gantt.length - 1].pid === "IDLE") {
        gantt[gantt.length - 1].end = t + 1;
      } else {
        gantt.push({ pid: "IDLE", start: t, end: t + 1 });
      }
    }

    if (completed.size === processes.length) {
      timeline.push({
        tick: t + 1,
        runningId: "IDLE",
        readyQueue: [],
        processStates: processes.reduce((acc, p) => {
          acc[p.id] = {
            pid: p.id,
            status: "COMPLETED",
            remainingTime: 0,
            waitingTime: metrics[p.id].waitingTime,
            turnaroundTime: metrics[p.id].turnaroundTime,
            responseTime: metrics[p.id].responseTime
          };
          return acc;
        }, {})
      });
      break;
    }
  }

  const processMetrics = processes.map(p => {
    const m = metrics[p.id];
    m.turnaroundTime = m.completionTime - m.arrivalTime;
    m.waitingTime = m.turnaroundTime - m.burstTime;
    if (m.waitingTime < 0) m.waitingTime = 0;
    return m;
  });

  const totalTime = timeline[timeline.length - 1].tick;
  const idleTime = gantt.reduce((acc, g) => g.pid === "IDLE" ? acc + (g.end - g.start) : acc, 0);

  const summary = {
    avgWaitingTime: processMetrics.reduce((acc, m) => acc + m.waitingTime, 0) / processes.length,
    avgTurnaroundTime: processMetrics.reduce((acc, m) => acc + m.turnaroundTime, 0) / processes.length,
    avgResponseTime: processMetrics.reduce((acc, m) => acc + m.responseTime, 0) / processes.length,
    throughput: processes.length / (totalTime || 1),
    cpuUtilization: ((totalTime - idleTime) / (totalTime || 1)) * 100,
    totalTime
  };

  return { algorithmId: 'rr', algorithmName: `Round Robin (RR, Q=${timeQuantum})`, gantt, timeline, processMetrics, summary };
}

// Priority Scheduling (Non-Preemptive)
function runPriorityNonPreemptive(processes) {
  const gantt = [];
  const timeline = [];
  const metrics = {};
  
  processes.forEach(p => {
    metrics[p.id] = {
      pid: p.id,
      burstTime: p.burstTime,
      arrivalTime: p.arrivalTime,
      priority: p.priority,
      completionTime: 0,
      waitingTime: 0,
      turnaroundTime: 0,
      responseTime: -1
    };
  });

  let runningProcess = null;
  const readyQueue = [];
  const completed = new Set();
  const remaining = {};
  processes.forEach(p => { remaining[p.id] = p.burstTime; });

  const totalBurst = processes.reduce((acc, p) => acc + p.burstTime, 0);
  const maxArrival = Math.max(...processes.map(p => p.arrivalTime), 0);
  const maxTime = totalBurst + maxArrival + 10;

  for (let t = 0; t <= maxTime; t++) {
    // Add arrived processes
    processes.forEach(p => {
      if (p.arrivalTime === t && !completed.has(p.id) && !readyQueue.includes(p.id) && (!runningProcess || runningProcess.id !== p.id)) {
        readyQueue.push(p.id);
      }
    });

    // Allocate CPU if idle: Sort ready queue by priority (lower number = higher priority), then arrivalTime
    if (!runningProcess && readyQueue.length > 0) {
      readyQueue.sort((a, b) => {
        const pa = processes.find(p => p.id === a);
        const pb = processes.find(p => p.id === b);
        if (pa.priority !== pb.priority) return pa.priority - pb.priority;
        return pa.arrivalTime - pb.arrivalTime;
      });
      const pid = readyQueue.shift();
      runningProcess = processes.find(p => p.id === pid);
      if (metrics[pid].responseTime === -1) {
        metrics[pid].responseTime = t - metrics[pid].arrivalTime;
      }
    }

    // Capture state
    timeline.push({
      tick: t,
      runningId: runningProcess ? runningProcess.id : "IDLE",
      readyQueue: [...readyQueue],
      processStates: processes.reduce((acc, p) => {
        let status = "NOT_ARRIVED";
        if (completed.has(p.id)) {
          status = "COMPLETED";
        } else if (runningProcess && runningProcess.id === p.id) {
          status = "RUNNING";
        } else if (readyQueue.includes(p.id)) {
          status = "READY";
        } else if (t > p.arrivalTime) {
          status = "READY";
        }
        acc[p.id] = {
          pid: p.id,
          status,
          remainingTime: remaining[p.id],
          waitingTime: status === "READY" ? (metrics[p.id].waitingTime + 1) : metrics[p.id].waitingTime,
          turnaroundTime: (status === "READY" || status === "RUNNING") ? (metrics[p.id].turnaroundTime + 1) : metrics[p.id].turnaroundTime,
          responseTime: metrics[p.id].responseTime === -1 ? null : metrics[p.id].responseTime
        };
        if (status === "READY") metrics[p.id].waitingTime++;
        if (status === "READY" || status === "RUNNING") metrics[p.id].turnaroundTime++;
        return acc;
      }, {})
    });

    // Process tick
    if (runningProcess) {
      if (gantt.length === 0 || gantt[gantt.length - 1].pid !== runningProcess.id) {
        gantt.push({ pid: runningProcess.id, start: t, end: t + 1 });
      } else {
        gantt[gantt.length - 1].end = t + 1;
      }

      remaining[runningProcess.id]--;

      if (remaining[runningProcess.id] === 0) {
        completed.add(runningProcess.id);
        metrics[runningProcess.id].completionTime = t + 1;
        runningProcess = null;
      }
    } else {
      if (gantt.length > 0 && gantt[gantt.length - 1].pid === "IDLE") {
        gantt[gantt.length - 1].end = t + 1;
      } else {
        gantt.push({ pid: "IDLE", start: t, end: t + 1 });
      }
    }

    if (completed.size === processes.length) {
      timeline.push({
        tick: t + 1,
        runningId: "IDLE",
        readyQueue: [],
        processStates: processes.reduce((acc, p) => {
          acc[p.id] = {
            pid: p.id,
            status: "COMPLETED",
            remainingTime: 0,
            waitingTime: metrics[p.id].waitingTime,
            turnaroundTime: metrics[p.id].turnaroundTime,
            responseTime: metrics[p.id].responseTime
          };
          return acc;
        }, {})
      });
      break;
    }
  }

  const processMetrics = processes.map(p => {
    const m = metrics[p.id];
    m.turnaroundTime = m.completionTime - m.arrivalTime;
    m.waitingTime = m.turnaroundTime - m.burstTime;
    if (m.waitingTime < 0) m.waitingTime = 0;
    return m;
  });

  const totalTime = timeline[timeline.length - 1].tick;
  const idleTime = gantt.reduce((acc, g) => g.pid === "IDLE" ? acc + (g.end - g.start) : acc, 0);

  const summary = {
    avgWaitingTime: processMetrics.reduce((acc, m) => acc + m.waitingTime, 0) / processes.length,
    avgTurnaroundTime: processMetrics.reduce((acc, m) => acc + m.turnaroundTime, 0) / processes.length,
    avgResponseTime: processMetrics.reduce((acc, m) => acc + m.responseTime, 0) / processes.length,
    throughput: processes.length / (totalTime || 1),
    cpuUtilization: ((totalTime - idleTime) / (totalTime || 1)) * 100,
    totalTime
  };

  return { algorithmId: 'priority_np', algorithmName: 'Priority Scheduling (Non-Preemptive)', gantt, timeline, processMetrics, summary };
}

// Priority Scheduling (Preemptive)
function runPriorityPreemptive(processes) {
  const gantt = [];
  const timeline = [];
  const metrics = {};
  
  processes.forEach(p => {
    metrics[p.id] = {
      pid: p.id,
      burstTime: p.burstTime,
      arrivalTime: p.arrivalTime,
      priority: p.priority,
      completionTime: 0,
      waitingTime: 0,
      turnaroundTime: 0,
      responseTime: -1
    };
  });

  let runningProcess = null;
  const readyQueue = [];
  const completed = new Set();
  const remaining = {};
  processes.forEach(p => { remaining[p.id] = p.burstTime; });

  const totalBurst = processes.reduce((acc, p) => acc + p.burstTime, 0);
  const maxArrival = Math.max(...processes.map(p => p.arrivalTime), 0);
  const maxTime = totalBurst + maxArrival + 10;

  for (let t = 0; t <= maxTime; t++) {
    // 1. Add arrived processes
    processes.forEach(p => {
      if (p.arrivalTime === t && !completed.has(p.id) && !readyQueue.includes(p.id) && (!runningProcess || runningProcess.id !== p.id)) {
        readyQueue.push(p.id);
      }
    });

    // 2. Preemptive Check: compare running process with all ready candidates
    const candidates = [...readyQueue];
    if (runningProcess) candidates.push(runningProcess.id);

    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const pa = processes.find(p => p.id === a);
        const pb = processes.find(p => p.id === b);
        if (pa.priority !== pb.priority) return pa.priority - pb.priority; // Lower number is higher priority
        return pa.arrivalTime - pb.arrivalTime; // First arrived wins tie
      });

      const bestPid = candidates[0];

      if (runningProcess && runningProcess.id !== bestPid) {
        readyQueue.push(runningProcess.id);
        runningProcess = null;
      }

      if (!runningProcess) {
        runningProcess = processes.find(p => p.id === bestPid);
        const idx = readyQueue.indexOf(bestPid);
        if (idx !== -1) readyQueue.splice(idx, 1);
        
        if (metrics[bestPid].responseTime === -1) {
          metrics[bestPid].responseTime = t - metrics[bestPid].arrivalTime;
        }
      }
    }

    // Capture state
    timeline.push({
      tick: t,
      runningId: runningProcess ? runningProcess.id : "IDLE",
      readyQueue: [...readyQueue],
      processStates: processes.reduce((acc, p) => {
        let status = "NOT_ARRIVED";
        if (completed.has(p.id)) {
          status = "COMPLETED";
        } else if (runningProcess && runningProcess.id === p.id) {
          status = "RUNNING";
        } else if (readyQueue.includes(p.id)) {
          status = "READY";
        } else if (t > p.arrivalTime) {
          status = "READY";
        }
        acc[p.id] = {
          pid: p.id,
          status,
          remainingTime: remaining[p.id],
          waitingTime: status === "READY" ? (metrics[p.id].waitingTime + 1) : metrics[p.id].waitingTime,
          turnaroundTime: (status === "READY" || status === "RUNNING") ? (metrics[p.id].turnaroundTime + 1) : metrics[p.id].turnaroundTime,
          responseTime: metrics[p.id].responseTime === -1 ? null : metrics[p.id].responseTime
        };
        if (status === "READY") metrics[p.id].waitingTime++;
        if (status === "READY" || status === "RUNNING") metrics[p.id].turnaroundTime++;
        return acc;
      }, {})
    });

    // Process tick
    if (runningProcess) {
      if (gantt.length === 0 || gantt[gantt.length - 1].pid !== runningProcess.id) {
        gantt.push({ pid: runningProcess.id, start: t, end: t + 1 });
      } else {
        gantt[gantt.length - 1].end = t + 1;
      }

      remaining[runningProcess.id]--;

      if (remaining[runningProcess.id] === 0) {
        completed.add(runningProcess.id);
        metrics[runningProcess.id].completionTime = t + 1;
        runningProcess = null;
      }
    } else {
      if (gantt.length > 0 && gantt[gantt.length - 1].pid === "IDLE") {
        gantt[gantt.length - 1].end = t + 1;
      } else {
        gantt.push({ pid: "IDLE", start: t, end: t + 1 });
      }
    }

    if (completed.size === processes.length) {
      timeline.push({
        tick: t + 1,
        runningId: "IDLE",
        readyQueue: [],
        processStates: processes.reduce((acc, p) => {
          acc[p.id] = {
            pid: p.id,
            status: "COMPLETED",
            remainingTime: 0,
            waitingTime: metrics[p.id].waitingTime,
            turnaroundTime: metrics[p.id].turnaroundTime,
            responseTime: metrics[p.id].responseTime
          };
          return acc;
        }, {})
      });
      break;
    }
  }

  const processMetrics = processes.map(p => {
    const m = metrics[p.id];
    m.turnaroundTime = m.completionTime - m.arrivalTime;
    m.waitingTime = m.turnaroundTime - m.burstTime;
    if (m.waitingTime < 0) m.waitingTime = 0;
    return m;
  });

  const totalTime = timeline[timeline.length - 1].tick;
  const idleTime = gantt.reduce((acc, g) => g.pid === "IDLE" ? acc + (g.end - g.start) : acc, 0);

  const summary = {
    avgWaitingTime: processMetrics.reduce((acc, m) => acc + m.waitingTime, 0) / processes.length,
    avgTurnaroundTime: processMetrics.reduce((acc, m) => acc + m.turnaroundTime, 0) / processes.length,
    avgResponseTime: processMetrics.reduce((acc, m) => acc + m.responseTime, 0) / processes.length,
    throughput: processes.length / (totalTime || 1),
    cpuUtilization: ((totalTime - idleTime) / (totalTime || 1)) * 100,
    totalTime
  };

  return { algorithmId: 'priority_p', algorithmName: 'Priority Scheduling (Preemptive)', gantt, timeline, processMetrics, summary };
}

// Helper to run all 6 algorithms
function runAllAlgorithms(processes, timeQuantum) {
  return {
    fcfs: runFCFS(processes),
    sjf: runSJF(processes),
    srtf: runSRTF(processes),
    rr: runRR(processes, timeQuantum),
    priority_np: runPriorityNonPreemptive(processes),
    priority_p: runPriorityPreemptive(processes)
  };
}

// --- API ENDPOINTS ---

// GET /api/history
app.get('/api/history', (req, res) => {
  const sims = getSimulations();
  res.json(sims);
});

// POST /api/schedule
app.post('/api/schedule', (req, res) => {
  const { processes, timeQuantum } = req.body;
  if (!processes || !Array.isArray(processes) || processes.length === 0) {
    return res.status(400).json({ error: "Processes array is required." });
  }

  const results = runAllAlgorithms(processes, Number(timeQuantum || 2));
  saveSimulation({ processes, timeQuantum }, results);

  res.json(results);
});

// --- VITE DEV MODE MIDDLEWARE / PRODUCTION STATIC FILE SERVING ---
async function startServer() {
  initDB();

  if (process.env.NODE_ENV === 'production') {
    // Serve static files from dist/
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    // Vite middleware
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
