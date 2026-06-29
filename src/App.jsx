import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, Pause, SkipForward, RotateCcw, Plus, Trash2, Cpu, 
  History, BarChart2, Sun, Moon, Shuffle, Activity, RefreshCw,
  ChevronRight, Zap, HelpCircle 
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, 
  ResponsiveContainer, LineChart, Line
} from 'recharts';

const COLOR_PALETTE = [
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#8b5cf6', // Violet
  '#f43f5e', // Rose
  '#06b6d4', // Cyan
  '#84cc16', // Lime
];

export default function App() {
  // Theme state
  const [darkMode, setDarkMode] = useState(true);

  // Navigation tabs
  const [activeTab, setActiveTab] = useState('simulator'); // 'simulator', 'comparison', 'history'

  // Input States
  const [processes, setProcesses] = useState([
    { id: 'P1', arrivalTime: 0, burstTime: 6, priority: 3, color: '#3b82f6' },
    { id: 'P2', arrivalTime: 2, burstTime: 4, priority: 1, color: '#10b981' },
    { id: 'P3', arrivalTime: 4, burstTime: 2, priority: 4, color: '#f59e0b' },
    { id: 'P4', arrivalTime: 5, burstTime: 5, priority: 2, color: '#ec4899' }
  ]);
  const [newId, setNewId] = useState('P5');
  const [newArrival, setNewArrival] = useState(0);
  const [newBurst, setNewBurst] = useState(4);
  const [newPriority, setNewPriority] = useState(1);
  const [newColor, setNewColor] = useState('#8b5cf6');
  const [timeQuantum, setTimeQuantum] = useState(2);

  // Active Algorithm for the simulator view
  const [activeAlgo, setActiveAlgo] = useState('fcfs'); // 'fcfs', 'sjf', 'srtf', 'rr', 'priority_np', 'priority_p'

  // Simulation Results state
  const [simulationResults, setSimulationResults] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  // Playback States
  const [currentTick, setCurrentTick] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(800); // ms per tick
  const playbackIntervalRef = useRef(null);

  // Simulation Logs (SQLite history) state
  const [history, setHistory] = useState([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);

  // Apply dark mode class to root element
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // Run simulation whenever processes, timeQuantum change
  useEffect(() => {
    triggerSimulation();
  }, [processes, timeQuantum]);

  // Playback timer effect
  useEffect(() => {
    if (isPlaying) {
      playbackIntervalRef.current = setInterval(() => {
        setCurrentTick(prev => {
          if (!simulationResults || !simulationResults[activeAlgo]) return prev;
          const maxTick = simulationResults[activeAlgo].summary.totalTime;
          if (prev >= maxTick) {
            setIsPlaying(false);
            return maxTick;
          }
          return prev + 1;
        });
      }, playbackSpeed);
    } else {
      if (playbackIntervalRef.current) clearInterval(playbackIntervalRef.current);
    }

    return () => {
      if (playbackIntervalRef.current) clearInterval(playbackIntervalRef.current);
    };
  }, [isPlaying, playbackSpeed, simulationResults, activeAlgo]);

  // Get simulations history on load
  useEffect(() => {
    fetchHistory();
  }, []);

  const triggerSimulation = async () => {
    if (processes.length === 0) {
      setSimulationResults(null);
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch('/api/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ processes, timeQuantum })
      });
      const data = await res.json();
      setSimulationResults(data);
      
      // Auto adjust current tick if it exceeds the new maximum tick
      if (data[activeAlgo]) {
        const maxTick = data[activeAlgo].summary.totalTime;
        if (currentTick > maxTick) {
          setCurrentTick(maxTick);
        }
      }
    } catch (err) {
      console.error('Failed to run simulation:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchHistory = async () => {
    setIsHistoryLoading(true);
    try {
      const res = await fetch('/api/history');
      const data = await res.json();
      setHistory(data);
    } catch (err) {
      console.error('Failed to fetch simulation logs:', err);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const handleAddProcess = (e) => {
    e.preventDefault();
    if (!newId.trim()) return;
    if (processes.find(p => p.id === newId)) {
      alert("Process ID must be unique!");
      return;
    }

    const newProcess = {
      id: newId,
      arrivalTime: Number(newArrival),
      burstTime: Number(newBurst),
      priority: Number(newPriority),
      color: newColor
    };

    const updated = [...processes, newProcess];
    setProcesses(updated);

    // Auto-generate next suggested PID
    const numericPart = parseInt(newId.replace(/\D/g, '')) || 0;
    setNewId(`P${numericPart + 1}`);
    // Auto-pick next palette color
    const colorIndex = updated.length % COLOR_PALETTE.length;
    setNewColor(COLOR_PALETTE[colorIndex]);
  };

  const handleDeleteProcess = (pid) => {
    setProcesses(processes.filter(p => p.id !== pid));
  };

  const handleRandomWorkload = (type = 'random') => {
    setIsPlaying(false);
    setCurrentTick(0);

    let list = [];
    if (type === 'convoy') {
      list = [
        { id: 'P1', arrivalTime: 0, burstTime: 30, priority: 3, color: COLOR_PALETTE[0] },
        { id: 'P2', arrivalTime: 1, burstTime: 2, priority: 1, color: COLOR_PALETTE[1] },
        { id: 'P3', arrivalTime: 2, burstTime: 3, priority: 4, color: COLOR_PALETTE[2] },
        { id: 'P4', arrivalTime: 3, burstTime: 1, priority: 2, color: COLOR_PALETTE[3] }
      ];
    } else if (type === 'priority') {
      list = [
        { id: 'P1', arrivalTime: 0, burstTime: 5, priority: 4, color: COLOR_PALETTE[0] },
        { id: 'P2', arrivalTime: 1, burstTime: 4, priority: 1, color: COLOR_PALETTE[1] },
        { id: 'P3', arrivalTime: 3, burstTime: 6, priority: 2, color: COLOR_PALETTE[2] },
        { id: 'P4', arrivalTime: 4, burstTime: 3, priority: 3, color: COLOR_PALETTE[3] }
      ];
    } else if (type === 'preemptive-clash') {
      list = [
        { id: 'P1', arrivalTime: 0, burstTime: 10, priority: 3, color: COLOR_PALETTE[0] },
        { id: 'P2', arrivalTime: 2, burstTime: 2, priority: 1, color: COLOR_PALETTE[1] },
        { id: 'P3', arrivalTime: 3, burstTime: 4, priority: 2, color: COLOR_PALETTE[2] }
      ];
    } else {
      // General Random
      const count = Math.floor(Math.random() * 3) + 3; // 3 to 5 processes
      for (let i = 1; i <= count; i++) {
        list.push({
          id: `P${i}`,
          arrivalTime: Math.floor(Math.random() * 8),
          burstTime: Math.floor(Math.random() * 10) + 1,
          priority: Math.floor(Math.random() * 5) + 1,
          color: COLOR_PALETTE[i % COLOR_PALETTE.length]
        });
      }
    }
    setProcesses(list);
    setNewId(`P${list.length + 1}`);
  };

  const handleRestore = (run) => {
    setProcesses(run.inputs.processes);
    setTimeQuantum(run.inputs.timeQuantum);
    setSimulationResults(run.results);
    setCurrentTick(0);
    setIsPlaying(false);
    setActiveTab('simulator');
  };

  const activeAlgoData = simulationResults ? simulationResults[activeAlgo] : null;
  const currentTickData = (activeAlgoData && activeAlgoData.timeline) 
    ? activeAlgoData.timeline.find(t => t.tick === currentTick) || activeAlgoData.timeline[activeAlgoData.timeline.length - 1]
    : null;

  // Prepare Recharts bar chart comparing algorithms
  const comparisonData = simulationResults ? Object.keys(simulationResults).map(key => {
    const alg = simulationResults[key];
    return {
      name: alg.algorithmId.toUpperCase(),
      fullName: alg.algorithmName,
      'Avg Waiting Time': Number(alg.summary.avgWaitingTime.toFixed(2)),
      'Avg Turnaround Time': Number(alg.summary.avgTurnaroundTime.toFixed(2)),
      'Avg Response Time': Number(alg.summary.avgResponseTime.toFixed(2)),
      'CPU Utilization %': Number(alg.summary.cpuUtilization.toFixed(1)),
      'Throughput (p/tick)': Number(alg.summary.throughput.toFixed(3)),
    };
  }) : [];

  return (
    <div className={`min-h-screen transition-colors duration-200 ${darkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-800'}`}>
      
      {/* HEADER / NAVIGATION */}
      <header className={`sticky top-0 z-40 border-b px-4 py-3 shadow-md backdrop-blur-md ${darkMode ? 'bg-slate-900/90 border-slate-800' : 'bg-white/90 border-slate-200'}`}>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl bg-blue-600 text-white shadow-lg`}>
              <Cpu className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight">OS CPU Scheduler</h1>
              <p className={`text-xs ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>Interactive Playback Simulator & Analytics Suite</p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <button 
              id="nav-simulator"
              onClick={() => setActiveTab('simulator')}
              className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
                activeTab === 'simulator' 
                  ? 'bg-blue-600 text-white shadow-md' 
                  : `hover:bg-slate-200 dark:hover:bg-slate-800 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`
              }`}
            >
              Simulator & Playback
            </button>
            <button 
              id="nav-comparison"
              onClick={() => setActiveTab('comparison')}
              className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
                activeTab === 'comparison' 
                  ? 'bg-blue-600 text-white shadow-md' 
                  : `hover:bg-slate-200 dark:hover:bg-slate-800 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`
              }`}
            >
              Comparison Analytics
            </button>
            <button 
              id="nav-history"
              onClick={() => { setActiveTab('history'); fetchHistory(); }}
              className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                activeTab === 'history' 
                  ? 'bg-blue-600 text-white shadow-md' 
                  : `hover:bg-slate-200 dark:hover:bg-slate-800 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`
              }`}
            >
              <History className="w-4 h-4" />
              History Logs
            </button>

            <span className="h-6 w-px bg-slate-700 mx-2 hidden sm:inline" />

            {/* THEME TOGGLE */}
            <button
              id="theme-toggle"
              onClick={() => setDarkMode(!darkMode)}
              className={`p-2 rounded-lg transition-colors border ${
                darkMode ? 'bg-slate-800 border-slate-700 text-amber-400 hover:bg-slate-700' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <main className="max-w-7xl mx-auto p-4 md:p-6">
        
        {/* VIEW 1: SIMULATOR & PLAYBACK */}
        {activeTab === 'simulator' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* LEFT PANEL: Process Form & Workloads (lg:col-span-4) */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              
              {/* WORKLOAD FORM */}
              <div className={`p-5 rounded-2xl border shadow-sm ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                  <Activity className="w-5 h-5 text-blue-500" />
                  Add Processes
                </h2>
                
                <form onSubmit={handleAddProcess} className="flex flex-col gap-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-400">Process ID</label>
                      <input 
                        type="text" 
                        value={newId} 
                        onChange={(e) => setNewId(e.target.value)}
                        className={`w-full px-3 py-1.5 text-sm rounded-lg border focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                          darkMode ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-slate-100 border-slate-200 text-slate-800'
                        }`}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-400">Color Tag</label>
                      <div className="flex gap-1.5 items-center mt-1">
                        {COLOR_PALETTE.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setNewColor(c)}
                            className="w-5 h-5 rounded-full border border-slate-600 cursor-pointer transition-transform duration-100 active:scale-95"
                            style={{ 
                              backgroundColor: c,
                              transform: newColor === c ? 'scale(1.2)' : 'none',
                              boxShadow: newColor === c ? '0 0 8px currentColor' : 'none'
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-400" title="Arrival Time">Arrival</label>
                      <input 
                        type="number" 
                        min="0"
                        value={newArrival} 
                        onChange={(e) => setNewArrival(e.target.value)}
                        className={`w-full px-3 py-1.5 text-sm rounded-lg border focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                          darkMode ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-slate-100 border-slate-200 text-slate-800'
                        }`}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-400" title="Burst Time (Execution CPU time)">Burst</label>
                      <input 
                        type="number" 
                        min="1"
                        value={newBurst} 
                        onChange={(e) => setNewBurst(e.target.value)}
                        className={`w-full px-3 py-1.5 text-sm rounded-lg border focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                          darkMode ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-slate-100 border-slate-200 text-slate-800'
                        }`}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-400" title="Lower priority number means higher scheduling priority">Priority</label>
                      <input 
                        type="number" 
                        min="1"
                        value={newPriority} 
                        onChange={(e) => setNewPriority(e.target.value)}
                        className={`w-full px-3 py-1.5 text-sm rounded-lg border focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                          darkMode ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-slate-100 border-slate-200 text-slate-800'
                        }`}
                        required
                      />
                    </div>
                  </div>

                  <button 
                    type="submit" 
                    className="w-full mt-2 py-2 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Add Process
                  </button>
                </form>

                {/* QUANTUM FIELD */}
                <div className="mt-4 pt-4 border-t border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-400">RR Time Quantum</label>
                    <p className="text-[10px] text-slate-500">Only affects Round Robin (RR)</p>
                  </div>
                  <input 
                    type="number" 
                    min="1"
                    max="10"
                    value={timeQuantum} 
                    onChange={(e) => setTimeQuantum(Math.max(1, parseInt(e.target.value) || 2))}
                    className={`w-20 px-3 py-1 text-center font-bold text-sm rounded-lg border focus:outline-none ${
                      darkMode ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-slate-100 border-slate-200 text-slate-800'
                    }`}
                  />
                </div>
              </div>

              {/* GENERATORS AND CONTROLS */}
              <div className={`p-5 rounded-2xl border shadow-sm ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
                  <Shuffle className="w-4 h-4 text-blue-500" />
                  Load Course Presets
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <button 
                    onClick={() => handleRandomWorkload('random')}
                    className={`py-2 px-3 text-xs rounded-lg font-semibold border transition-colors ${
                      darkMode ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300' : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    🎲 Uniform Random
                  </button>
                  <button 
                    onClick={() => handleRandomWorkload('convoy')}
                    className={`py-2 px-3 text-xs rounded-lg font-semibold border transition-colors ${
                      darkMode ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300' : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                    title="A very large burst first, followed by tiny bursts"
                  >
                    🚛 Convoy Effect
                  </button>
                  <button 
                    onClick={() => handleRandomWorkload('priority')}
                    className={`py-2 px-3 text-xs rounded-lg font-semibold border transition-colors ${
                      darkMode ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300' : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    🎖️ Priority-heavy
                  </button>
                  <button 
                    onClick={() => handleRandomWorkload('preemptive-clash')}
                    className={`py-2 px-3 text-xs rounded-lg font-semibold border transition-colors ${
                      darkMode ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300' : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    ⚡ Preemption Clash
                  </button>
                </div>
              </div>

              {/* ACTIVE QUEUE TABLE */}
              <div className={`p-5 rounded-2xl border shadow-sm flex-1 ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-500" />
                    Active Workload ({processes.length})
                  </h3>
                  {processes.length > 0 && (
                    <button 
                      onClick={() => setProcesses([])}
                      className="text-xs text-red-500 hover:underline"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                {processes.length === 0 ? (
                  <div className="py-12 text-center text-slate-500 text-xs">
                    No active processes in workload. Add custom processes or load preset examples.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800">
                          <th className="pb-2">PID</th>
                          <th className="pb-2">Arrival</th>
                          <th className="pb-2">Burst</th>
                          <th className="pb-2">Priority</th>
                          <th className="pb-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {processes.map((p) => (
                          <tr key={p.id} className="border-b border-slate-800/50 hover:bg-slate-800/20">
                            <td className="py-2 flex items-center gap-1.5 font-bold">
                              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                              {p.id}
                            </td>
                            <td className="py-2">{p.arrivalTime}</td>
                            <td className="py-2">{p.burstTime}</td>
                            <td className="py-2">{p.priority}</td>
                            <td className="py-2 text-right">
                              <button 
                                onClick={() => handleDeleteProcess(p.id)}
                                className="p-1 hover:bg-red-500/20 text-red-400 rounded transition-colors cursor-pointer"
                                title="Delete process"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

            </div>

            {/* RIGHT PANEL: Interactive Simulation Playback, Gantt, Metrics (lg:col-span-8) */}
            <div className="lg:col-span-8 flex flex-col gap-6">

              {/* ALGO TABS */}
              <div className={`p-2 rounded-2xl border flex flex-wrap gap-1 ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                {[
                  { id: 'fcfs', label: 'FCFS' },
                  { id: 'sjf', label: 'SJF' },
                  { id: 'srtf', label: 'SRTF (Preemp)' },
                  { id: 'rr', label: 'Round Robin' },
                  { id: 'priority_np', label: 'Priority (NP)' },
                  { id: 'priority_p', label: 'Priority (P)' }
                ].map((alg) => (
                  <button
                    key={alg.id}
                    onClick={() => {
                      setActiveAlgo(alg.id);
                      setCurrentTick(0);
                      setIsPlaying(false);
                    }}
                    className={`flex-1 py-2 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                      activeAlgo === alg.id 
                        ? 'bg-blue-600 text-white shadow' 
                        : `hover:bg-slate-200 dark:hover:bg-slate-800 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`
                    }`}
                  >
                    {alg.label}
                  </button>
                ))}
              </div>

              {/* TIMELINE PLAYBACK CONTROLS */}
              <div className={`p-5 rounded-2xl border shadow-sm ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                  
                  {/* Current Tick indicator */}
                  <div className="flex items-center gap-4">
                    <div className={`px-4 py-2 rounded-xl text-center border ${darkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-300'}`}>
                      <div className="text-[10px] uppercase font-bold text-slate-500">Tick</div>
                      <div className="text-2xl font-black text-blue-500">{currentTick}</div>
                    </div>
                    
                    <div className="text-left">
                      <h3 className="font-extrabold text-sm flex items-center gap-1.5">
                        <Zap className="w-4 h-4 text-amber-500" />
                        {activeAlgoData?.algorithmName || 'Running simulation...'}
                      </h3>
                      <p className="text-xs text-slate-400">
                        CPU Status at T={currentTick}: {
                          currentTickData?.runningId === 'IDLE' 
                            ? <span className="text-amber-500 font-bold">💤 Idle</span> 
                            : <span className="text-emerald-500 font-bold">⚡ Running {currentTickData?.runningId}</span>
                        }
                      </p>
                    </div>
                  </div>

                  {/* Buttons */}
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => {
                        setCurrentTick(0);
                        setIsPlaying(false);
                      }}
                      className={`p-2 rounded-lg border hover:bg-slate-800/50 ${darkMode ? 'border-slate-800 bg-slate-950 text-slate-300' : 'border-slate-300 bg-white text-slate-700'}`}
                      title="Reset timeline"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    
                    <button 
                      onClick={() => {
                        if (currentTick > 0) {
                          setCurrentTick(t => t - 1);
                          setIsPlaying(false);
                        }
                      }}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border hover:bg-slate-800/50 ${darkMode ? 'border-slate-800 bg-slate-950 text-slate-300' : 'border-slate-300 bg-white text-slate-700'}`}
                    >
                      Step Back
                    </button>

                    <button 
                      onClick={() => setIsPlaying(!isPlaying)}
                      className={`px-4 py-2 text-xs font-bold rounded-lg text-white shadow transition-all flex items-center gap-1.5 cursor-pointer ${
                        isPlaying ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="w-4 h-4" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 animate-bounce" /> Play
                        </>
                      )}
                    </button>

                    <button 
                      onClick={() => {
                        if (!activeAlgoData) return;
                        const maxTick = activeAlgoData.summary.totalTime;
                        if (currentTick < maxTick) {
                          setCurrentTick(t => t + 1);
                          setIsPlaying(false);
                        }
                      }}
                      className={`p-2 rounded-lg border hover:bg-slate-800/50 ${darkMode ? 'border-slate-800 bg-slate-950 text-slate-300' : 'border-slate-300 bg-white text-slate-700'}`}
                      title="Step forward"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Playback speed slider */}
                  <div className="flex flex-col gap-1 w-full md:w-36">
                    <div className="flex justify-between text-[10px] font-bold text-slate-500">
                      <span>Speed</span>
                      <span>{playbackSpeed}ms</span>
                    </div>
                    <input 
                      type="range" 
                      min="200" 
                      max="2000" 
                      step="100"
                      value={playbackSpeed} 
                      onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>

                </div>

                {/* CURRENT READY QUEUE AT TICK T */}
                <div className="mt-4 p-3 rounded-xl flex items-center gap-3 text-xs bg-slate-800/20 border border-slate-800">
                  <span className="font-bold text-slate-400">Ready Queue at T={currentTick}:</span>
                  <div className="flex gap-2 items-center flex-wrap">
                    {currentTickData?.readyQueue.length === 0 ? (
                      <span className="text-slate-500 text-xs italic">Queue Empty</span>
                    ) : (
                      currentTickData?.readyQueue.map((pid, idx) => {
                        const pInfo = processes.find(p => p.id === pid);
                        return (
                          <div 
                            key={pid + '_' + idx}
                            className="px-2.5 py-1 rounded-md font-bold flex items-center gap-1.5 shadow"
                            style={{ backgroundColor: pInfo ? pInfo.color + '22' : '#88888822', border: `1px solid ${pInfo ? pInfo.color : '#888'}` }}
                          >
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: pInfo ? pInfo.color : '#888' }} />
                            {pid}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* GANTT CHART TIMELINE */}
              <div className={`p-5 rounded-2xl border shadow-sm ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <h3 className="text-sm font-bold mb-4 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-blue-500" />
                  Gantt Chart (Execution Timeline)
                </h3>

                {processes.length === 0 ? (
                  <div className="py-16 text-center text-xs text-slate-500">
                    No timeline to render. Please add processes above.
                  </div>
                ) : !activeAlgoData ? (
                  <div className="py-16 text-center text-xs text-slate-500">
                    Loading Gantt Chart...
                  </div>
                ) : (
                  <div className="relative">
                    {/* Tick markings ruler */}
                    <div className="flex select-none border-b border-slate-700/50 pb-2 mb-2 text-[10px] text-slate-500 font-mono">
                      {Array.from({ length: activeAlgoData.summary.totalTime + 1 }).map((_, i) => {
                        const isMajor = i % 5 === 0 || i === activeAlgoData.summary.totalTime;
                        return (
                          <div 
                            key={i} 
                            style={{ width: `${100 / (activeAlgoData.summary.totalTime || 1)}%` }}
                            className="flex flex-col items-center border-l border-slate-800/40 relative h-6"
                          >
                            <span className={isMajor ? "font-bold text-slate-400" : "opacity-30"}>
                              {isMajor ? i : ''}
                            </span>
                            <span className="absolute bottom-0 w-px h-1 bg-slate-500" />
                          </div>
                        );
                      })}
                    </div>

                    {/* Gantt block representation */}
                    <div className="relative flex h-14 rounded-xl overflow-hidden bg-slate-950 border border-slate-800 select-none">
                      {activeAlgoData.gantt.map((block, idx) => {
                        const pInfo = processes.find(p => p.id === block.pid);
                        const blockWidth = ((block.end - block.start) / (activeAlgoData.summary.totalTime || 1)) * 100;
                        return (
                          <div
                            key={idx}
                            className="relative flex flex-col items-center justify-center border-r border-slate-950 h-full cursor-pointer transition-all hover:brightness-110"
                            style={{ 
                              width: `${blockWidth}%`, 
                              backgroundColor: pInfo ? pInfo.color : '#475569',
                              opacity: currentTick >= block.start ? 1 : 0.25 
                            }}
                            title={`${block.pid}: T=${block.start} to T=${block.end}`}
                          >
                            <span className="text-white font-black text-xs tracking-wider">{block.pid}</span>
                            <span className="text-[9px] text-white/75 font-mono">
                              {block.end - block.start}t
                            </span>
                          </div>
                        );
                      })}

                      {/* Current Tick Overlay Cursor */}
                      <div 
                        className="absolute top-0 bottom-0 w-1 bg-red-500 z-10 transition-all duration-300"
                        style={{ 
                          left: `${(currentTick / (activeAlgoData.summary.totalTime || 1)) * 100}%`,
                          boxShadow: '0 0 12px #ef4444'
                        }}
                      >
                        <div className="absolute -top-1.5 -left-1 w-3 h-3 rounded-full bg-red-500" />
                      </div>
                    </div>

                    <p className="text-[10px] text-slate-500 mt-2 italic">
                      💡 Gray block represents standard CPU Idle time. Change algorithms to compare horizontal density.
                    </p>
                  </div>
                )}
              </div>

              {/* METRICS & CALCULATIONS TABLE */}
              <div className={`p-5 rounded-2xl border shadow-sm ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <h3 className="text-sm font-bold mb-4 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-500" />
                  Calculations & Synchronization Table
                </h3>

                {processes.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    No calculations available. Load a workload.
                  </div>
                ) : !activeAlgoData ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    Simulating...
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="pb-3">Process ID</th>
                          <th className="pb-3">Arrival (A)</th>
                          <th className="pb-3">Burst (B)</th>
                          <th className="pb-3" title="Lower value is higher priority">Priority</th>
                          <th className="pb-3 text-blue-400">Completion (C)</th>
                          <th className="pb-3 text-emerald-400">Turnaround (TAT)</th>
                          <th className="pb-3 text-amber-400">Waiting (WT)</th>
                          <th className="pb-3 text-cyan-400">Response (RT)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {processes.map((proc) => {
                          // Look up calculated metrics dynamically for visual synchronization
                          const metric = activeAlgoData.processMetrics.find(m => m.pid === proc.id) || {
                            completionTime: 0,
                            turnaroundTime: 0,
                            waitingTime: 0,
                            responseTime: 0
                          };
                          
                          // Look up running/completed tick states to render dynamic calculations live!
                          const liveState = currentTickData?.processStates[proc.id] || {
                            status: "NOT_ARRIVED",
                            remainingTime: proc.burstTime,
                            waitingTime: 0,
                            turnaroundTime: 0,
                            responseTime: null
                          };

                          return (
                            <tr 
                              key={proc.id} 
                              className={`border-b border-slate-800/40 hover:bg-slate-800/10 transition-colors ${
                                currentTickData?.runningId === proc.id ? 'bg-blue-500/5' : ''
                              }`}
                            >
                              <td className="py-3 font-bold flex items-center gap-2">
                                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: proc.color }} />
                                {proc.id}
                                {currentTickData?.runningId === proc.id && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] bg-emerald-500/20 text-emerald-400 animate-pulse font-semibold">
                                    RUNNING
                                  </span>
                                )}
                                {liveState.status === "COMPLETED" && (
                                  <span className="text-[9px] text-slate-500 font-semibold">
                                    ✓
                                  </span>
                                )}
                              </td>
                              <td className="py-3">{proc.arrivalTime}</td>
                              <td className="py-3">
                                {proc.burstTime}
                                <span className="text-[10px] text-slate-500 ml-1">
                                  ({liveState.remainingTime} left)
                                </span>
                              </td>
                              <td className="py-3 font-mono">{proc.priority}</td>
                              
                              <td className="py-3 font-mono font-bold text-blue-500">
                                {liveState.status === "COMPLETED" ? metric.completionTime : "-"}
                              </td>
                              
                              <td className="py-3 font-mono text-emerald-500">
                                {liveState.turnaroundTime}
                                <span className="text-[9px] text-slate-500 ml-1">
                                  (final: {metric.turnaroundTime})
                                </span>
                              </td>
                              
                              <td className="py-3 font-mono text-amber-500">
                                {liveState.waitingTime}
                                <span className="text-[9px] text-slate-500 ml-1">
                                  (final: {metric.waitingTime})
                                </span>
                              </td>
                              
                              <td className="py-3 font-mono text-cyan-500">
                                {liveState.responseTime !== null ? liveState.responseTime : "-"}
                                <span className="text-[9px] text-slate-500 ml-1">
                                  (final: {metric.responseTime})
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* Overall Summary Row cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-800">
                      <div className={`p-3 rounded-xl border ${darkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-300'}`}>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">Avg Waiting Time</div>
                        <div className="text-lg font-extrabold text-amber-400">
                          {activeAlgoData.summary.avgWaitingTime.toFixed(2)} <span className="text-xs text-slate-500 font-normal">ticks</span>
                        </div>
                      </div>
                      <div className={`p-3 rounded-xl border ${darkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-300'}`}>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">Avg Turnaround Time</div>
                        <div className="text-lg font-extrabold text-emerald-400">
                          {activeAlgoData.summary.avgTurnaroundTime.toFixed(2)} <span className="text-xs text-slate-500 font-normal">ticks</span>
                        </div>
                      </div>
                      <div className={`p-3 rounded-xl border ${darkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-300'}`}>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">CPU Utilization</div>
                        <div className="text-lg font-extrabold text-blue-500">
                          {activeAlgoData.summary.cpuUtilization.toFixed(1)}%
                        </div>
                      </div>
                      <div className={`p-3 rounded-xl border ${darkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-300'}`}>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">Throughput</div>
                        <div className="text-lg font-extrabold text-cyan-400">
                          {activeAlgoData.summary.throughput.toFixed(3)} <span className="text-[10px] text-slate-500 font-normal">p/t</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

            </div>

          </div>
        )}

        {/* VIEW 2: COMPARISON ANALYTICS */}
        {activeTab === 'comparison' && (
          <div className="flex flex-col gap-6">
            
            {!simulationResults ? (
              <div className={`p-16 text-center border rounded-2xl ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <HelpCircle className="w-12 h-12 text-slate-600 mx-auto mb-4 animate-bounce" />
                <h3 className="text-lg font-bold">No Simulation Run Found</h3>
                <p className="text-sm text-slate-400 max-w-md mx-auto mt-2">
                  Create or import processes inside the "Simulator & Playback" tab first to generate detailed multi-metric comparisons.
                </p>
              </div>
            ) : (
              <>
                {/* METRICS COMPARISON TABLE */}
                <div className={`p-5 rounded-2xl border shadow-sm ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                  <h3 className="text-base font-bold mb-4 flex items-center gap-2">
                    <BarChart2 className="w-5 h-5 text-blue-500" />
                    Overall Algorithm Performance Comparison Matrix
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400 font-semibold">
                          <th className="pb-3">Algorithm</th>
                          <th className="pb-3 text-amber-400">Avg Waiting Time (WT)</th>
                          <th className="pb-3 text-emerald-400">Avg Turnaround Time (TAT)</th>
                          <th className="pb-3 text-cyan-400">Avg Response Time (RT)</th>
                          <th className="pb-3 text-blue-400">CPU Utilization %</th>
                          <th className="pb-3 text-pink-400">Throughput (processes/tick)</th>
                          <th className="pb-3 text-right text-slate-300">Total Simulation Duration</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.keys(simulationResults).map(key => {
                          const alg = simulationResults[key];
                          // Identify the best algorithm dynamically
                          const isBestWT = alg.summary.avgWaitingTime === Math.min(...Object.values(simulationResults).map(a => a.summary.avgWaitingTime));
                          const isBestTAT = alg.summary.avgTurnaroundTime === Math.min(...Object.values(simulationResults).map(a => a.summary.avgTurnaroundTime));

                          return (
                            <tr key={key} className="border-b border-slate-800/40 hover:bg-slate-800/20">
                              <td className="py-4 font-bold">{alg.algorithmName}</td>
                              <td className="py-4 font-mono font-bold text-sm">
                                <span className={isBestWT ? "px-2 py-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30" : "text-amber-400"}>
                                  {alg.summary.avgWaitingTime.toFixed(2)}
                                </span>
                              </td>
                              <td className="py-4 font-mono font-bold text-sm">
                                <span className={isBestTAT ? "px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30" : "text-emerald-400"}>
                                  {alg.summary.avgTurnaroundTime.toFixed(2)}
                                </span>
                              </td>
                              <td className="py-4 font-mono text-cyan-400">{alg.summary.avgResponseTime.toFixed(2)}</td>
                              <td className="py-4 font-mono text-blue-400 font-semibold">{alg.summary.cpuUtilization.toFixed(1)}%</td>
                              <td className="py-4 font-mono text-pink-400">{alg.summary.throughput.toFixed(3)}</td>
                              <td className="py-4 font-mono text-right text-slate-300">{alg.summary.totalTime} ticks</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* CHARTS CONTAINER (GANTT VS CHART) */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  
                  {/* BAR CHART: Avg Wait & Turnaround Time */}
                  <div className={`p-5 rounded-2xl border shadow-sm ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                    <h3 className="text-sm font-bold mb-4">Average Waiting & Turnaround Time Comparison</h3>
                    <div className="h-80 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={comparisonData}
                          margin={{ top: 10, right: 10, left: 0, bottom: 5 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? "#334155" : "#cbd5e1"} />
                          <XAxis dataKey="name" stroke={darkMode ? "#94a3b8" : "#475569"} />
                          <YAxis stroke={darkMode ? "#94a3b8" : "#475569"} />
                          <Tooltip 
                            contentStyle={{ 
                              backgroundColor: darkMode ? '#0f172a' : '#ffffff', 
                              borderColor: darkMode ? '#334155' : '#cbd5e1',
                              color: darkMode ? '#f8fafc' : '#0f172a'
                            }} 
                          />
                          <Legend />
                          <Bar dataKey="Avg Waiting Time" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="Avg Turnaround Time" fill="#10b981" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* LINE CHART: CPU Utilization Efficiency */}
                  <div className={`p-5 rounded-2xl border shadow-sm ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                    <h3 className="text-sm font-bold mb-4">CPU Utilization Efficiency Comparisons (%)</h3>
                    <div className="h-80 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={comparisonData}
                          margin={{ top: 10, right: 10, left: 0, bottom: 5 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? "#334155" : "#cbd5e1"} />
                          <XAxis dataKey="name" stroke={darkMode ? "#94a3b8" : "#475569"} />
                          <YAxis domain={[0, 100]} stroke={darkMode ? "#94a3b8" : "#475569"} />
                          <Tooltip 
                            contentStyle={{ 
                              backgroundColor: darkMode ? '#0f172a' : '#ffffff', 
                              borderColor: darkMode ? '#334155' : '#cbd5e1',
                              color: darkMode ? '#f8fafc' : '#0f172a'
                            }} 
                          />
                          <Legend />
                          <Bar dataKey="CPU Utilization %" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                </div>

                {/* THEORETICAL SUMMARY TIP CARD */}
                <div className={`p-5 rounded-2xl border flex items-start gap-4 ${darkMode ? 'bg-blue-950/25 border-blue-900/40 text-blue-200' : 'bg-blue-50 border-blue-200 text-blue-800'}`}>
                  <HelpCircle className="w-6 h-6 text-blue-500 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold text-sm">OS Student Reference & Lab Notes:</h4>
                    <p className="text-xs mt-1 leading-relaxed">
                      1. **Convoy Effect:** FCFS is non-preemptive. If a heavy burst process (like 30t) arrives first, smaller bursts get blocked, causing average waiting time to spike. Try loading the **Convoy Effect Preset** to see this live.
                      <br />
                      2. **SJF Minimization Proof:** SJF scheduling is mathematically optimal for minimizing average waiting times because ordering shorter bursts first packs completion times closer to origin tick zero.
                    </p>
                  </div>
                </div>
              </>
            )}

          </div>
        )}

        {/* VIEW 4: SIMULATION HISTORY */}
        {activeTab === 'history' && (
          <div className={`p-6 rounded-2xl border shadow-sm ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <History className="w-5 h-5 text-blue-500" />
                  Stored Simulation Logs (SQLite API History)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">Click restore to load previous course workloads instantly</p>
              </div>

              <button 
                onClick={fetchHistory}
                className={`p-2 rounded-lg border hover:bg-slate-800/50 ${darkMode ? 'border-slate-800 text-slate-300' : 'border-slate-200 text-slate-700'}`}
                title="Refresh History Logs"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {isHistoryLoading ? (
              <div className="py-16 text-center text-xs text-slate-500">
                Fetching simulation records from SQLite db...
              </div>
            ) : history.length === 0 ? (
              <div className="py-16 text-center text-slate-500 text-xs italic">
                No history entries found in local scheduler.db file database. Run some scheduling computations above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="pb-3">Timestamp</th>
                      <th className="pb-3">Sim ID</th>
                      <th className="pb-3">Processes List</th>
                      <th className="pb-3">RR Quantum</th>
                      <th className="pb-3">Best WT Algorithm</th>
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((run) => {
                      // Dynamically calculate best waiting time algorithm
                      let bestAlg = 'N/A';
                      let minWT = Infinity;
                      if (run.results) {
                        Object.keys(run.results).forEach(k => {
                          const avgWT = run.results[k].summary.avgWaitingTime;
                          if (avgWT < minWT) {
                            minWT = avgWT;
                            bestAlg = run.results[k].algorithmName;
                          }
                        });
                      }

                      return (
                        <tr key={run.id} className="border-b border-slate-800/40 hover:bg-slate-800/10">
                          <td className="py-4 font-mono">{new Date(run.timestamp).toLocaleString()}</td>
                          <td className="py-4 text-slate-400 font-mono text-[10px]">{run.id}</td>
                          <td className="py-4">
                            <div className="flex gap-1 items-center flex-wrap">
                              {run.inputs.processes.map(p => (
                                <span 
                                  key={p.id} 
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white shadow-sm"
                                  style={{ backgroundColor: p.color }}
                                >
                                  {p.id}({p.burstTime}t)
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-4 font-mono font-bold text-slate-300">{run.inputs.timeQuantum}</td>
                          <td className="py-4">
                            <span className="px-2 py-1 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20 font-bold">
                              {bestAlg}
                            </span>
                          </td>
                          <td className="py-4 text-right">
                            <button 
                              onClick={() => handleRestore(run)}
                              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] flex items-center gap-1 ml-auto cursor-pointer"
                            >
                              Restore <ChevronRight className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

      </main>

      {/* FOOTER */}
      <footer className={`mt-12 py-6 border-t text-center text-xs ${darkMode ? 'bg-slate-900 border-slate-800 text-slate-500' : 'bg-white border-slate-200 text-slate-400'}`}>
        <p>© 2026 CPU Scheduler Simulation Suite & OS Class Assistant.</p>
      </footer>

    </div>
  );
}
