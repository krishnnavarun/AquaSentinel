import React, { useState, useEffect, useRef } from 'react';
import { 
  Activity, 
  AlertTriangle, 
  Droplet, 
  TrendingUp, 
  ShieldAlert, 
  RefreshCw,
  Info,
  DollarSign,
  Radio,
  Cpu,
  Layers
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceArea
} from 'recharts';
import API_BASE_URL from './api';

const WATER_COST_PER_LITER = 0.05; // ₹0.05 per Liter (₹50 per 1000L)


export default function App() {
  const [network, setNetwork] = useState({ nodes: [], links: [] });
  const [readings, setReadings] = useState(null);
  const [selectedNodeId, setSelectedNodeId] = useState('sundarapuram'); // Default to Node A (Leak)
  const [status, setStatus] = useState('connecting'); // 'connecting', 'connected', 'reconnecting'
  const [currentProfile, setCurrentProfile] = useState('default');
  const [totalWaterLost, setTotalWaterLost] = useState(0);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulateSuccess, setSimulateSuccess] = useState(null);
  const [auditNodeA, setAuditNodeA] = useState('reservoir');
  const [auditNodeB, setAuditNodeB] = useState('sundarapuram');
  
  // Track previous readings to accumulate water loss
  const prevSimTime = useRef(null);

  // Fetch static network topology on load
  useEffect(() => {
    fetch(`${API_BASE_URL}/network`)
      .then(res => {
        if (!res.ok) throw new Error("Failed to load network");
        return res.json();
      })
      .then(data => {
        setNetwork(data);
      })
      .catch(err => {
        console.error("Network topology fetch error:", err);
        setStatus('reconnecting');
      });
  }, []);

  // Poll current readings every 2 seconds
  const fetchReadings = () => {
    fetch(`${API_BASE_URL}/readings`)
      .then(res => {
        if (!res.ok) throw new Error("Telemetry polling failed");
        return res.json();
      })
      .then(data => {
        setReadings(data);
        setStatus('connected');
        
        // Accumulate water loss over time
        // Each simulated step is 15 minutes.
        // Water loss is returned in L/hr. 15 min = 0.25 hours.
        if (prevSimTime.current !== data.sim_time) {
          let stepLoss = 0;
          Object.values(data.readings).forEach(node => {
            if (node.anomaly && node.anomaly.water_loss) {
              // Add loss for this 15-minute step
              stepLoss += (node.anomaly.water_loss * 0.25);
            }
          });
          setTotalWaterLost(prev => prev + stepLoss);
          prevSimTime.current = data.sim_time;
        }
      })
      .catch(err => {
        console.error("Telemetry fetch error:", err);
        setStatus('reconnecting');
      });
  };

  const handleProfileChange = (newProfile) => {
    setCurrentProfile(newProfile);
    fetch(`${API_BASE_URL}/set-profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: newProfile })
    })
      .then(res => {
        if (!res.ok) throw new Error("Failed to change profile");
        return res.json();
      })
      .then(() => {
        fetch(`${API_BASE_URL}/network`)
          .then(res => res.json())
          .then(data => setNetwork(data));
        fetchReadings();
      })
      .catch(err => {
        console.error("Profile change error:", err);
      });
  };

  useEffect(() => {
    // Initial fetch
    fetchReadings();
    
    // Polling interval
    const interval = setInterval(fetchReadings, 2000);
    return () => clearInterval(interval);
  }, []);

  // Trigger simulate leak
  const handleSimulateLeak = () => {
    setIsSimulating(true);
    setSimulateSuccess(null);
    fetch(`${API_BASE_URL}/simulate-leak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    })
      .then(res => {
        if (!res.ok) throw new Error("Leak injection failed");
        return res.json();
      })
      .then(data => {
        setIsSimulating(false);
        setSimulateSuccess(data.node_id);
        fetchReadings(); // Immediate refresh
        setTimeout(() => setSimulateSuccess(null), 4000);
      })
      .catch(err => {
        console.error("Simulate leak error:", err);
        setIsSimulating(false);
        alert("Failed to inject simulation leak.");
      });
  };

  // Reset simulation
  const handleResetSimulation = () => {
    fetch(`${API_BASE_URL}/reset`, { method: 'POST' })
      .then(() => {
        setTotalWaterLost(0);
        fetchReadings();
      });
  };

  // Create a helper map for quick node lookups by ID
  const nodesMap = {};
  network.nodes.forEach(node => {
    nodesMap[node.id] = node;
  });

  // Runs a diagnostic audit along the path between node A and node B
  const runPipelineAudit = (nodeAId, nodeBId) => {
    if (!nodeAId || !nodeBId || nodeAId === nodeBId) return null;
    if (Object.keys(nodesMap).length === 0) return null;
    
    // Check if nodeA is ancestor of nodeB, or vice versa
    let path = [];
    let current = nodesMap[nodeBId];
    let found = false;
    
    while (current) {
      path.unshift(current.id);
      if (current.id === nodeAId) {
        found = true;
        break;
      }
      current = current.parent ? nodesMap[current.parent] : null;
    }
    
    if (!found) {
      path = [];
      current = nodesMap[nodeAId];
      while (current) {
        path.push(current.id);
        if (current.id === nodeBId) {
          found = true;
          break;
        }
        current = current.parent ? nodesMap[current.parent] : null;
      }
    }
    
    if (!found) {
      return {
        status: 'error',
        message: 'Selected nodes are not in the same pipeline branch. Selected points must be upstream/downstream of each other (e.g., Gademedu OHT to a street).'
      };
    }
    
    const segments = [];
    let totalLoss = 0;
    let leakDetected = false;
    
    for (let i = 0; i < path.length - 1; i++) {
      const u = path[i];
      const v = path[i+1];
      const segmentId = `${u}-${v}`;
      
      const vReading = readings?.readings?.[v];
      const isLeaking = vReading?.anomaly?.localized_pipe === segmentId;
      const segmentLoss = isLeaking ? (vReading?.anomaly?.water_loss || 0) : 0;
      
      if (isLeaking) {
        leakDetected = true;
        totalLoss += segmentLoss;
      }
      
      segments.push({
        id: segmentId,
        sourceName: nodesMap[u]?.name.split(' - ')[1] || nodesMap[u]?.name.split(' - ')[0] || nodesMap[u]?.name,
        targetName: nodesMap[v]?.name.split(' - ')[1] || nodesMap[v]?.name.split(' - ')[0] || nodesMap[v]?.name,
        status: isLeaking ? 'critical' : 'healthy',
        loss: segmentLoss
      });
    }
    
    return {
      status: 'success',
      path: path.map(id => nodesMap[id]?.name.split(' - ')[1] || nodesMap[id]?.name.split(' - ')[0] || nodesMap[id]?.name),
      segments,
      leakDetected,
      totalLoss
    };
  };

  // Helper to extract active alerts
  const activeAlerts = [];
  if (readings && readings.readings) {
    Object.values(readings.readings).forEach(node => {
      if (node.status !== 'healthy' && node.anomaly) {
        activeAlerts.push({
          id: node.id,
          name: node.name,
          ...node.anomaly,
          status: node.status,
          flow: node.flow,
          pressure: node.pressure
        });
      }
    });
  }

  // Cost conversion
  const totalRevenueLost = Math.round(totalWaterLost * WATER_COST_PER_LITER);
  const activeNodeData = readings?.readings?.[selectedNodeId] || null;

  // Calculate anomaly shading windows for Recharts
  const getAnomalyWindows = (history) => {
    if (!history) return [];
    const windows = [];
    let start = null;
    for (let i = 0; i < history.length; i++) {
      const pt = history[i];
      if (pt.is_anomaly && start === null) {
        start = pt.timestamp;
      } else if (!pt.is_anomaly && start !== null) {
        windows.push({ x1: start, x2: history[i - 1].timestamp });
        start = null;
      }
    }
    if (start !== null) {
      windows.push({ x1: start, x2: history[history.length - 1].timestamp });
    }
    return windows;
  };

  const chartData = activeNodeData?.history || [];
  const anomalyWindows = getAnomalyWindows(chartData);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* HEADER SECTION */}
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center space-x-3">
          <div className="bg-teal-500/10 p-2 rounded-lg border border-teal-500/20">
            <Droplet className="h-6 w-6 text-teal-400 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-100">AQUASENTINEL</h1>
              <span className="bg-slate-800 border border-slate-700 text-slate-400 text-xs px-2 py-0.5 rounded font-mono font-medium">v1.2</span>
            </div>
            <p className="text-xs text-slate-400 font-mono tracking-wider">STATE WATER SUPPLY & DRAINAGE BOARD • SCADA CONSOLE</p>
          </div>
        </div>

        {/* Status Indicators & Reset Control */}
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-1.5 text-xs text-slate-400 bg-slate-800/50 border border-slate-700/50 px-2.5 py-1.5 rounded transition font-mono">
            <span className="text-slate-500">DISTRICT:</span>
            <select
              value={currentProfile}
              onChange={(e) => handleProfileChange(e.target.value)}
              className="bg-transparent border-none text-slate-200 outline-none cursor-pointer focus:ring-0 font-sans font-semibold text-xs"
            >
              <option value="default" className="bg-slate-900 text-slate-100">Coimbatore (R)</option>
              <option value="malayandipattinam" className="bg-slate-900 text-slate-100">Malayandipattinam Village</option>
              <option value="chennai" className="bg-slate-900 text-slate-100">Chennai Metro</option>
              <option value="coimbatore" className="bg-slate-900 text-slate-100">Coimbatore Corp</option>
              <option value="madurai" className="bg-slate-900 text-slate-100">Madurai Corp</option>
            </select>
          </div>

          <button 
            onClick={handleResetSimulation}
            className="flex items-center space-x-1.5 text-xs text-slate-400 hover:text-white bg-slate-800/50 hover:bg-slate-800 border border-slate-700/50 px-2.5 py-1.5 rounded transition font-mono"
            title="Reset simulated leaks to normal baseline"
          >
            <RefreshCw className="h-3 w-3" />
            <span>RESET MODEL</span>
          </button>

          <div className="flex items-center space-x-2 border border-slate-800 bg-slate-900/90 px-3 py-1.5 rounded-lg text-xs font-mono">
            <div className={`h-2.5 w-2.5 rounded-full ${
              status === 'connected' ? 'bg-teal-500 animate-pulse' : 
              status === 'reconnecting' ? 'bg-amber-500 animate-pulse' : 'bg-red-500'
            }`} />
            <span className="text-slate-300">
              {status === 'connected' ? 'CONNECTED' : 
               status === 'reconnecting' ? 'RECONNECTING' : 'OFFLINE'}
            </span>
            {readings && (
              <span className="text-slate-500 border-l border-slate-800 pl-2">
                SIM TIME: {readings.timestamp}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* TOP SUMMARY BAR */}
      <section className="bg-slate-900/40 border-b border-slate-800/80 px-6 py-4 grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Stat 1 */}
        <div className="bg-slate-900/90 border border-slate-800/60 rounded-xl p-4 flex items-center space-x-4 relative overflow-hidden">
          <div className="p-3 bg-red-500/10 text-red-400 border border-red-500/20 rounded-lg">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-mono">TOTAL LEAKAGE TODAY</p>
            <p className="text-2xl font-bold font-mono mt-0.5 text-red-400">
              {Math.round(totalWaterLost).toLocaleString()} <span className="text-sm font-normal text-slate-400">L</span>
            </p>
          </div>
          <div className="absolute top-0 right-0 h-16 w-16 bg-red-500/5 rounded-bl-full pointer-events-none" />
        </div>

        {/* Stat 2 */}
        <div className="bg-slate-900/90 border border-slate-800/60 rounded-xl p-4 flex items-center space-x-4 relative overflow-hidden">
          <div className="p-3 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg">
            <DollarSign className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-mono">REVENUE IMPACT (EST.)</p>
            <p className="text-2xl font-bold font-mono mt-0.5 text-amber-400">
              ₹{totalRevenueLost.toLocaleString()}
            </p>
          </div>
          <div className="absolute top-0 right-0 h-16 w-16 bg-amber-500/5 rounded-bl-full pointer-events-none" />
        </div>

        {/* Stat 3 */}
        <div className="bg-slate-900/90 border border-slate-800/60 rounded-xl p-4 flex items-center space-x-4 relative overflow-hidden">
          <div className="p-3 bg-teal-500/10 text-teal-400 border border-teal-500/20 rounded-lg">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-mono">ACTIVE ALERTS</p>
            <p className="text-2xl font-bold font-mono mt-0.5 text-teal-400">
              {activeAlerts.length} <span className="text-sm font-normal text-slate-500">/ 12 Nodes</span>
            </p>
          </div>
          <div className="absolute top-0 right-0 h-16 w-16 bg-teal-500/5 rounded-bl-full pointer-events-none" />
        </div>

        {/* Stat 4 - Benchmark */}
        <div className="bg-slate-900/90 border border-slate-800/60 rounded-xl p-4 flex flex-col justify-center">
          <div className="flex items-center space-x-2 text-xs text-teal-400 font-mono mb-1">
            <TrendingUp className="h-4 w-4" />
            <span>DETECTION EFFICIENCY</span>
          </div>
          <div className="text-xs text-slate-400 leading-relaxed font-mono">
            Manual Sweep: <span className="text-red-400 font-bold">2–4 weeks</span> <br />
            AquaSentinel AI: <span className="text-teal-400 font-bold">&lt; 1 min (Real-Time)</span>
          </div>
        </div>
      </section>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 p-6 overflow-hidden">
        
        {/* LEFT COLUMN: ACTIVE ALERTS LIST (4 cols) */}
        <aside className="lg:col-span-3 flex flex-col space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center space-x-2">
              <ShieldAlert className="h-4 w-4 text-red-500" />
              <span>Telemetry Alert Log</span>
            </h2>
            <span className="text-xs font-mono bg-red-950 text-red-400 px-2 py-0.5 rounded-full border border-red-900/50">
              {activeAlerts.length} Active
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 pr-1 max-h-[500px] lg:max-h-[calc(100vh-320px)]">
            {activeAlerts.length === 0 ? (
              <div className="border border-dashed border-slate-800 rounded-xl p-6 text-center text-slate-500 flex flex-col items-center justify-center h-full min-h-[150px]">
                <Activity className="h-8 w-8 mb-2 opacity-30 text-teal-500" />
                <p className="text-sm font-medium">All network nodes healthy</p>
                <p className="text-xs mt-1">No anomalies detected in active zones.</p>
              </div>
            ) : (
              activeAlerts.map(alert => (
                <div 
                  key={alert.id}
                  onClick={() => setSelectedNodeId(alert.id)}
                  className={`border cursor-pointer transition rounded-xl p-4 ${
                    selectedNodeId === alert.id 
                      ? 'bg-slate-900 border-red-500/60 shadow-lg shadow-red-950/20' 
                      : 'bg-slate-900/50 border-slate-800/80 hover:border-slate-700/60'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-sm text-slate-100">{alert.name}</h3>
                      <span className={`inline-block text-[10px] font-mono px-2 py-0.5 rounded-full mt-1 border ${
                        alert.type === 'Leak Suspected' ? 'bg-red-950/80 text-red-400 border-red-900/50' :
                        alert.type === 'Illegal Usage Suspected' ? 'bg-amber-950/80 text-amber-400 border-amber-900/50' :
                        'bg-slate-850 text-slate-400 border-slate-700/50'
                      }`}>
                        {alert.type.toUpperCase()}
                      </span>
                    </div>
                    <span className="text-xs font-mono font-bold text-red-400">
                      {alert.confidence}% Conf.
                    </span>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-800/60 grid grid-cols-2 gap-2 text-xs font-mono">
                    <div>
                      <p className="text-[10px] text-slate-500">LOSS RATE</p>
                      <p className="font-bold text-slate-300">
                        {alert.water_loss > 0 ? `${alert.water_loss} L/hr` : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">REVENUE LOSS</p>
                      <p className="font-bold text-slate-300">
                        {alert.revenue_loss > 0 ? `₹${alert.revenue_loss}/day` : '—'}
                      </p>
                    </div>
                  </div>
                  
                  {alert.localized_pipe && (
                    <div className="mt-2 text-[10px] font-mono text-teal-400 flex items-center space-x-1">
                      <Layers className="h-3 w-3" />
                      <span>Pipe segment localized: {alert.localized_pipe}</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </aside>

        {/* CENTER COLUMN: SVG MAP SCHEMATIC (9 cols total - split dynamically) */}
        <main className="lg:col-span-9 flex flex-col space-y-4">
          <div className="bg-slate-900/40 border border-slate-850 rounded-xl p-5 flex flex-col flex-1 relative min-h-[480px]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center space-x-2">
                  <Cpu className="h-4 w-4 text-teal-400" />
                  <span>Network Topology & SCADA Schematic</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">Click any node to examine active telemetry, pressure curves, and historical charts.</p>
              </div>

              {/* Legend */}
              <div className="flex items-center space-x-4 text-xs font-mono text-slate-400">
                <div className="flex items-center space-x-1.5">
                  <span className="h-3 w-3 rounded-full bg-teal-500" />
                  <span>Healthy</span>
                </div>
                <div className="flex items-center space-x-1.5">
                  <span className="h-3 w-3 rounded-full bg-amber-500" />
                  <span>Illegal Use</span>
                </div>
                <div className="flex items-center space-x-1.5">
                  <span className="h-3 w-3 rounded-full bg-red-500" />
                  <span>Leak</span>
                </div>
              </div>
            </div>

            {/* SVG SCHEMATIC RENDER */}
            <div className="flex-1 flex items-center justify-center relative bg-slate-950/50 rounded-xl border border-slate-900/80 p-2 overflow-hidden">
              <svg 
                viewBox="0 0 900 480" 
                className="w-full h-full max-h-[380px] select-none"
              >
                <defs>
                  {/* Grid overlay */}
                  <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                    <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(30, 41, 59, 0.2)" strokeWidth="1" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#grid)" />

                {/* Draw pipes (Links) first */}
                {network.links.map(link => {
                  const srcNode = network.nodes.find(n => n.id === link.source);
                  const tgtNode = network.nodes.find(n => n.id === link.target);
                  if (!srcNode || !tgtNode) return null;
                  
                  // Check if this specific pipe segment is localized as a leak
                  // Look in readings to find if target or source node reports localized leak on this link
                  let isPipeLeaking = false;
                  if (readings && readings.readings) {
                    const tgtReading = readings.readings[tgtNode.id];
                    if (tgtReading?.anomaly?.localized_pipe === link.id) {
                      isPipeLeaking = true;
                    }
                  }

                  return (
                    <g key={link.id}>
                      {/* Outer backing pipe for glow */}
                      <line
                        x1={srcNode.x}
                        y1={srcNode.y}
                        x2={tgtNode.x}
                        y2={tgtNode.y}
                        stroke={isPipeLeaking ? "#ef4444" : "#1e293b"}
                        strokeWidth={isPipeLeaking ? 6 : 4}
                        strokeLinecap="round"
                        className={isPipeLeaking ? "opacity-60 blur-xs" : ""}
                      />
                      {/* Flowing animated dash line */}
                      <line
                        x1={srcNode.x}
                        y1={srcNode.y}
                        x2={tgtNode.x}
                        y2={tgtNode.y}
                        stroke={isPipeLeaking ? "#f87171" : "#0d9488"}
                        strokeWidth={2}
                        strokeLinecap="round"
                        className={`animate-pipe-flow ${isPipeLeaking ? 'text-red-400' : ''}`}
                      />
                    </g>
                  );
                })}

                {/* Draw nodes */}
                {network.nodes.map(node => {
                  const nodeReading = readings?.readings?.[node.id] || null;
                  const isSelected = selectedNodeId === node.id;
                  const status = nodeReading?.status || 'healthy';
                  
                  // Color configuration based on status
                  let fillColor = '#0f172a';
                  let strokeColor = '#334155';
                  let statusGlow = null;

                  if (status === 'critical') {
                    fillColor = '#7f1d1d';
                    strokeColor = '#f87171';
                    statusGlow = <circle cx={node.x} cy={node.y} r={node.type === 'source' ? 26 : node.type === 'zone' ? 20 : 16} fill="none" stroke="#ef4444" strokeWidth="2" className="animate-leak-glow" />;
                  } else if (status === 'warning') {
                    fillColor = '#78350f';
                    strokeColor = '#fbbf24';
                    statusGlow = <circle cx={node.x} cy={node.y} r={node.type === 'source' ? 26 : node.type === 'zone' ? 20 : 16} fill="none" stroke="#f59e0b" strokeWidth="2" className="animate-leak-glow" />;
                  } else if (status === 'healthy') {
                    fillColor = '#0d9488';
                    strokeColor = '#2dd4bf';
                  }

                  const radius = node.type === 'source' ? 18 : node.type === 'zone' ? 13 : 9;

                  return (
                    <g 
                      key={node.id} 
                      transform="translate(0, 0)" 
                      className="cursor-pointer"
                      onClick={() => setSelectedNodeId(node.id)}
                    >
                      {statusGlow}
                      
                      {/* Selection Highlight Ring */}
                      {isSelected && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={radius + 6}
                          fill="none"
                          stroke="#10b981"
                          strokeWidth="2"
                          strokeDasharray="4 2"
                        />
                      )}

                      {/* Main Node Circle */}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={radius}
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth={2}
                        className="transition-all duration-300 hover:scale-110"
                      />

                      {/* Label Placement */}
                      {node.type === 'source' ? (
                        <text
                          x={node.x}
                          y={node.y + 35}
                          fill="#f1f5f9"
                          fontSize="11"
                          fontWeight="bold"
                          textAnchor="middle"
                          className="drop-shadow-md"
                        >
                          {node.name.split(' ')[0]}
                        </text>
                      ) : node.type === 'zone' ? (
                        <text
                          x={node.x}
                          y={node.y - 18}
                          fill="#cbd5e1"
                          fontSize="8"
                          fontWeight="medium"
                          textAnchor="middle"
                          className="drop-shadow-md"
                        >
                          {node.name}
                        </text>
                      ) : (
                        <text
                          x={node.x + 15}
                          y={node.y + 4}
                          fill="#94a3b8"
                          fontSize="10"
                          textAnchor="start"
                          className="font-semibold drop-shadow-md hover:fill-slate-100"
                        >
                          {node.name.split(' - ')[1]}
                        </text>
                      )}

                      {/* Small Live Telemetry Tag on SVG */}
                      {nodeReading && (
                        <text
                          x={node.x}
                          y={node.y + (node.type === 'source' ? 45 : node.type === 'zone' ? -7 : 14)}
                          fill={status === 'critical' ? '#f87171' : status === 'warning' ? '#fbbf24' : '#2dd4bf'}
                          fontSize="8"
                          fontFamily="monospace"
                          textAnchor={node.type === 'leaf' ? 'start' : 'middle'}
                          dx={node.type === 'leaf' ? 15 : 0}
                          className="opacity-70 font-semibold"
                        >
                          {nodeReading.flow} L/m
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* SIMULATE LEAK CONTROLS */}
            <div className="mt-4 flex items-center justify-between bg-slate-900/80 border border-slate-800 p-4 rounded-xl">
              <div className="flex items-center space-x-3">
                <div className="bg-amber-500/10 p-2 rounded-lg text-amber-400 border border-amber-500/20">
                  <Radio className="h-5 w-5 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Telemetry Injector</h3>
                  <p className="text-xs text-slate-500">Introduce a fresh dynamic anomaly to verify automated diagnostic rules.</p>
                </div>
              </div>

              <div className="flex items-center space-x-3">
                {simulateSuccess && (
                  <span className="text-xs font-mono text-teal-400 bg-teal-950 border border-teal-900/60 px-3 py-1.5 rounded-lg animate-fade-in">
                    Leak Injected: {nodesMap[simulateSuccess]?.name.split(' - ')[1] || simulateSuccess}
                  </span>
                )}
                <button
                  onClick={handleSimulateLeak}
                  disabled={isSimulating}
                  className={`flex items-center space-x-2 text-xs font-bold px-4 py-2.5 rounded-lg transition duration-200 border ${
                    isSimulating 
                      ? 'bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed' 
                      : 'bg-red-650 hover:bg-red-600 text-white border-red-500/20 shadow-md shadow-red-950/20 active:translate-y-0.5'
                  }`}
                >
                  <AlertTriangle className="h-4 w-4" />
                  <span>{isSimulating ? 'INJECTING...' : 'INJECT PIPELINE LEAK'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* MANUAL PIPELINE LINK AUDIT TOOL */}
          <div className="bg-slate-900/40 border border-slate-850 rounded-xl p-5 flex flex-col space-y-4">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center space-x-2">
                <Layers className="h-4 w-4 text-teal-400" />
                <span>Manual Pipeline Route Audit</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Select an upstream source and downstream target to trace and audit transmission losses.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              {/* Point A Dropdown */}
              <div className="md:col-span-5 flex flex-col space-y-1">
                <label className="text-[10px] font-mono text-slate-500 uppercase">Upstream Node (A)</label>
                <select
                  value={auditNodeA}
                  onChange={(e) => setAuditNodeA(e.target.value)}
                  className="bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-2 rounded-lg outline-none focus:border-teal-500/50 font-medium"
                >
                  {network.nodes.map(n => (
                    <option key={n.id} value={n.id}>{n.name}</option>
                  ))}
                </select>
              </div>

              {/* Arrow */}
              <div className="md:col-span-2 text-center text-slate-500 font-mono text-xs pt-4">
                ➡️
              </div>

              {/* Point B Dropdown */}
              <div className="md:col-span-5 flex flex-col space-y-1">
                <label className="text-[10px] font-mono text-slate-500 uppercase">Downstream Node (B)</label>
                <select
                  value={auditNodeB}
                  onChange={(e) => setAuditNodeB(e.target.value)}
                  className="bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-2 rounded-lg outline-none focus:border-teal-500/50 font-medium"
                >
                  {network.nodes.map(n => (
                    <option key={n.id} value={n.id}>{n.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Audit Diagnostic Output */}
            {(() => {
              const auditResult = runPipelineAudit(auditNodeA, auditNodeB);
              if (!auditResult) return null;

              if (auditResult.status === 'error') {
                return (
                  <div className="p-3 bg-red-950/20 border border-red-500/20 rounded-xl text-xs font-mono text-red-400">
                    ⚠️ {auditResult.message}
                  </div>
                );
              }

              return (
                <div className="bg-slate-950/40 border border-slate-900 p-4 rounded-xl space-y-3">
                  {/* Path Visual Tracing */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono text-slate-300">
                    <span className="text-[10px] text-slate-500 uppercase mr-1">ROUTE TRACE:</span>
                    {auditResult.path.map((name, i) => (
                      <React.Fragment key={i}>
                        <span className="bg-slate-900 border border-slate-800 px-2.5 py-1 rounded text-slate-300 font-semibold">{name}</span>
                        {i < auditResult.path.length - 1 && <span className="text-slate-600">➡️</span>}
                      </React.Fragment>
                    ))}
                  </div>

                  {/* Segment Details */}
                  <div className="space-y-2 mt-2">
                    <p className="text-[10px] font-mono text-slate-500 uppercase">Segment Telemetry Diagnosis</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {auditResult.segments.map(seg => (
                        <div key={seg.id} className={`border rounded-lg p-3 flex items-center justify-between text-xs font-mono ${
                          seg.status === 'critical' 
                            ? 'bg-red-950/10 border-red-500/20 text-red-400 shadow-md shadow-red-950/5 animate-pulse' 
                            : 'bg-slate-900/40 border-slate-800/60 text-slate-400'
                        }`}>
                          <div>
                            <span className="font-bold text-[10px] text-slate-500 block uppercase">SEGMENT</span>
                            <span>{seg.sourceName} to {seg.targetName}</span>
                          </div>
                          <div className="text-right">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase mb-1 ${
                              seg.status === 'critical' ? 'bg-red-950 text-red-400 border border-red-900/50' : 'bg-teal-950 text-teal-400 border border-teal-900/50'
                            }`}>
                              {seg.status === 'critical' ? 'LEAK DETECTED' : 'HEALTHY'}
                            </span>
                            {seg.loss > 0 && <span className="block font-bold text-red-400">{seg.loss} L/hr lost</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Path Conclusion Summary */}
                  <div className={`mt-2 p-3 rounded-lg border flex items-center space-x-2 text-xs font-mono ${
                    auditResult.leakDetected 
                      ? 'bg-red-950/30 border-red-500/30 text-red-300' 
                      : 'bg-teal-950/30 border-teal-500/30 text-teal-300'
                  }`}>
                    <div className={`h-2.5 w-2.5 rounded-full ${auditResult.leakDetected ? 'bg-red-500 animate-pulse' : 'bg-teal-500'}`} />
                    <span>
                      {auditResult.leakDetected 
                        ? `AUDIT CONCLUSION: CRITICAL. Pipeline rupture confirmed along route with a total loss rate of ${auditResult.totalLoss} L/hr (Estimated cost: ₹${Math.round(auditResult.totalLoss * 24 * WATER_COST_PER_LITER)}/day).` 
                        : 'AUDIT CONCLUSION: SECURE. No transmission loss or pressure drop detected along this route.'
                      }
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* TELEMETRY ANALYTICS DRAWER / DETAIL PANEL */}
          <section className="bg-slate-900/40 border border-slate-850 rounded-xl p-5">
            {activeNodeData ? (
              <div className="space-y-4">
                {/* Panel Header */}
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center space-x-3">
                    <div className="h-2 w-2 rounded-full bg-teal-400" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-200">{activeNodeData.name}</h3>
                      <p className="text-xs text-slate-500 font-mono">
                        Node ID: {activeNodeData.id} • Type: {nodesMap[activeNodeData.id]?.type.toUpperCase()}
                      </p>
                    </div>
                  </div>

                  {/* Telemetry Numbers */}
                  <div className="flex space-x-6 text-xs font-mono bg-slate-950/40 border border-slate-900/60 px-4 py-2 rounded-lg">
                    <div>
                      <span className="text-slate-500">FLOW: </span>
                      <span className="font-bold text-teal-400">{activeNodeData.flow} L/min</span>
                      {activeNodeData.expected_flow !== activeNodeData.flow && (
                        <span className="text-slate-500 text-[10px] block font-light">Exp: {activeNodeData.expected_flow}</span>
                      )}
                    </div>
                    <div className="border-l border-slate-800 pl-6">
                      <span className="text-slate-500">PRESSURE: </span>
                      <span className="font-bold text-cyan-400">{activeNodeData.pressure} bar</span>
                      {activeNodeData.expected_pressure !== activeNodeData.pressure && (
                        <span className="text-slate-500 text-[10px] block font-light">Exp: {activeNodeData.expected_pressure}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Details & Alert Explanation if any */}
                {activeNodeData.status !== 'healthy' && activeNodeData.anomaly && (
                  <div className={`p-4 rounded-xl border flex items-start space-x-3 ${
                    activeNodeData.anomaly.type === 'Leak Suspected' ? 'bg-red-950/20 border-red-500/20 text-red-300' :
                    'bg-amber-950/20 border-amber-500/20 text-amber-300'
                  }`}>
                    <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-1 font-mono">
                      <p className="font-bold">
                        DIAGNOSTIC STATUS: {activeNodeData.anomaly.type.toUpperCase()}
                      </p>
                      <p className="text-slate-400 font-sans leading-relaxed">
                        Algorithm identified an anomalous signature: rolling z-score of flow is {activeNodeData.flow_z} and pressure is {activeNodeData.pressure_z}. 
                        This represents a deviation of {Math.round((activeNodeData.flow - activeNodeData.expected_flow))} L/min from diurnal baseline.
                      </p>
                      {activeNodeData.anomaly.localized_pipe && (
                        <p className="text-teal-400 font-bold mt-1">
                          📍 Leak isolated on pipe link: [{activeNodeData.anomaly.localized_pipe}]
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Recharts Live Line Chart */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center space-x-2">
                    <Activity className="h-4 w-4 text-teal-500" />
                    <span>Real-time Telemetry History (Last 30 intervals)</span>
                  </h4>
                  <div className="h-60 w-full bg-slate-950/40 border border-slate-900/60 p-4 rounded-xl">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={chartData}
                        margin={{ top: 5, right: 5, left: -20, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(30, 41, 59, 0.3)" />
                        <XAxis 
                          dataKey="timestamp" 
                          stroke="#64748b" 
                          fontSize={9} 
                          tickLine={false}
                        />
                        <YAxis 
                          yAxisId="left" 
                          stroke="#0d9488" 
                          fontSize={9} 
                          tickLine={false} 
                          domain={['auto', 'auto']}
                          label={{ value: 'Flow (L/min)', angle: -90, position: 'insideLeft', style: { fill: '#0d9488', fontSize: 9 } }}
                        />
                        <YAxis 
                          yAxisId="right" 
                          orientation="right" 
                          stroke="#06b6d4" 
                          fontSize={9} 
                          tickLine={false} 
                          domain={['auto', 'auto']}
                          label={{ value: 'Pressure (bar)', angle: 90, position: 'insideRight', style: { fill: '#06b6d4', fontSize: 9 } }}
                        />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: '8px', fontSize: '11px' }}
                          labelStyle={{ color: '#94a3b8', fontWeight: 'bold' }}
                        />
                        <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                        
                        {/* Shading anomalous windows */}
                        {anomalyWindows.map((win, idx) => (
                          <ReferenceArea 
                            key={idx}
                            yAxisId="left"
                            x1={win.x1} 
                            x2={win.x2} 
                            fill="#ef4444" 
                            fillOpacity={0.15} 
                            strokeOpacity={0} 
                          />
                        ))}
                        
                        <Line 
                          yAxisId="left"
                          type="monotone" 
                          dataKey="flow" 
                          name="Actual Flow"
                          stroke="#0d9488" 
                          strokeWidth={2.5}
                          dot={false}
                          activeDot={{ r: 4 }}
                        />
                        <Line 
                          yAxisId="left"
                          type="monotone" 
                          dataKey="expected_flow" 
                          name="Expected Flow"
                          stroke="#115e59" 
                          strokeWidth={1}
                          strokeDasharray="4 4"
                          dot={false}
                        />
                        <Line 
                          yAxisId="right"
                          type="monotone" 
                          dataKey="pressure" 
                          name="Actual Pressure"
                          stroke="#06b6d4" 
                          strokeWidth={2.5}
                          dot={false}
                          activeDot={{ r: 4 }}
                        />
                        <Line 
                          yAxisId="right"
                          type="monotone" 
                          dataKey="expected_pressure" 
                          name="Expected Pressure"
                          stroke="#0e7490" 
                          strokeWidth={1}
                          strokeDasharray="4 4"
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex items-center space-x-2 mt-2 text-[10px] text-slate-500 font-mono justify-end">
                    <Info className="h-3 w-3" />
                    <span>Red shaded region indicates algorithm anomaly detection window</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center border border-dashed border-slate-800 rounded-xl text-slate-500">
                <p className="text-sm">Select any sensor node to inspect telemetry and charts</p>
              </div>
            )}
          </section>
        </main>
      </div>

      {/* FOOTER */}
      <footer className="border-t border-slate-900 bg-slate-950 px-6 py-4 flex flex-col md:flex-row items-center justify-between text-xs text-slate-500 font-mono">
        <p>© 2026 AQUASENTINEL INC. MUNICIPAL DIGITAL SCADA IMPLEMENTATION</p>
        <p className="mt-2 md:mt-0">SECURE SYSTEM INTERNET CONTEXT • LOCAL SCADA MODE</p>
      </footer>
    </div>
  );
}
