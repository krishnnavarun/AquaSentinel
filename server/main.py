import os
import math
import random
from typing import Dict, List, Optional
from fastapi import FastAPI, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="AquaSentinel API")

# Configure CORS origins
origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://aquasentinel-client.vercel.app",
    "https://aquasentinel.vercel.app",
]

prod_origin = os.getenv("CLIENT_ORIGIN")
if prod_origin:
    origins.append(prod_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- NETWORK TOPOLOGY MODEL ---
# 12-Node Tree Structure
# Reservoir (Root) -> Zone 1, Zone 2
# Zone 1 -> Zone 1A, Zone 1B
# Zone 2 -> Zone 2A, Zone 2B
# Zone 1A -> Sundarapuram, Gandhi Nagar
# Zone 1B -> Nehru Colony
# Zone 2A -> Shanti Nagar
# Zone 2B -> Rajendra Nagar
# Total = 12 nodes

active_profile = "default"

PROFILES = {
    "default": {
        "reservoir": "Reservoir (Treatment Plant)",
        "zone_1": "Zone 1 - North/East Main Feed",
        "zone_2": "Zone 2 - South/West Main Feed",
        "zone_1a": "Zone 1A - North Sector Feed",
        "zone_1b": "Zone 1B - East Sector Feed",
        "zone_2a": "Zone 2A - West Sector Feed",
        "zone_2b": "Zone 2B - South Sector Feed",
        "sundarapuram": "Zone 1A1 - Sundarapuram",
        "gandhi_nagar": "Zone 1A2 - Gandhi Nagar",
        "nehru_colony": "Zone 1B1 - Nehru Colony",
        "shanti_nagar": "Zone 2A1 - Shanti Nagar",
        "rajendra_nagar": "Zone 2B1 - Rajendra Nagar",
    },
    "chennai": {
        "reservoir": "Kilpauk Water Works",
        "zone_1": "Chennai North Feed Line",
        "zone_2": "Chennai South Feed Line",
        "zone_1a": "Anna Nagar Sector Main",
        "zone_1b": "Royapuram Sector Main",
        "zone_2a": "Adyar Sector Main",
        "zone_2b": "Mylapore Sector Main",
        "sundarapuram": "Anna Nagar - West Block",
        "gandhi_nagar": "Thirumangalam Colony",
        "nehru_colony": "Kasimedu Fishing Harbor",
        "shanti_nagar": "Besant Nagar - Beach Rd",
        "rajendra_nagar": "Mandaveli Flat Main",
    },
    "coimbatore": {
        "reservoir": "Siruvani Reservoir Intake",
        "zone_1": "Kovai North Feed Line",
        "zone_2": "Kovai South Feed Line",
        "zone_1a": "RS Puram Sector Main",
        "zone_1b": "Gandhipuram Sector Main",
        "zone_2a": "Ramanathapuram Sector Main",
        "zone_2b": "Singanallur Sector Main",
        "sundarapuram": "RS Puram - West Block",
        "gandhi_nagar": "Saibaba Colony Layout",
        "nehru_colony": "Peelamedu Tech Park",
        "shanti_nagar": "Kovaipudur Colony Area",
        "rajendra_nagar": "Ondipudur Residential",
    },
    "madurai": {
        "reservoir": "Vaigai Dam Treatment Plant",
        "zone_1": "Madurai North Feed Line",
        "zone_2": "Madurai South Feed Line",
        "zone_1a": "Sellur Sector Main",
        "zone_1b": "Mattuthavani Sector Main",
        "zone_2a": "Goripalayam Sector Main",
        "zone_2b": "Tirunagar Sector Main",
        "sundarapuram": "Sellur - West Block",
        "gandhi_nagar": "Narimedu Layout Area",
        "nehru_colony": "K.K. Nagar Residential",
        "shanti_nagar": "Anna Nagar Colony Area",
        "rajendra_nagar": "Palanganatham Junction",
    },
    "malayandipattinam": {
        "reservoir": "M'Pattinam - Main Intake",
        "zone_1": "Gademedu Road Pipeline",
        "zone_2": "Kovil Sector Pipeline",
        "zone_1a": "School Street Pipeline",
        "zone_1b": "Panchayat Road Pipeline",
        "zone_2a": "Mariamman Kovil Pipeline",
        "zone_2b": "South Colony Pipeline",
        "sundarapuram": "M'Pattinam - School Street",
        "gandhi_nagar": "M'Pattinam - Kottur Road",
        "nehru_colony": "M'Pattinam - Panchayat Office",
        "shanti_nagar": "M'Pattinam - Mariamman Kovil St",
        "rajendra_nagar": "M'Pattinam - South Colony",
    }
}

NODES = {
    "reservoir": {
        "id": "reservoir",
        "name": "Reservoir (Treatment Plant)",
        "type": "source",
        "parent": None,
        "base_flow": 280.0, # L/min base
        "base_pressure": 6.5, # bar
        "x": 80, "y": 250
    },
    "zone_1": {
        "id": "zone_1",
        "name": "Zone 1 - North/East Main Feed",
        "type": "zone",
        "parent": "reservoir",
        "base_flow": 150.0,
        "base_pressure": 5.5,
        "x": 260, "y": 150
    },
    "zone_2": {
        "id": "zone_2",
        "name": "Zone 2 - South/West Main Feed",
        "type": "zone",
        "parent": "reservoir",
        "base_flow": 130.0,
        "base_pressure": 5.4,
        "x": 260, "y": 350
    },
    "zone_1a": {
        "id": "zone_1a",
        "name": "Zone 1A - North Sector Feed",
        "type": "zone",
        "parent": "zone_1",
        "base_flow": 90.0,
        "base_pressure": 4.6,
        "x": 480, "y": 100
    },
    "zone_1b": {
        "id": "zone_1b",
        "name": "Zone 1B - East Sector Feed",
        "type": "zone",
        "parent": "zone_1",
        "base_flow": 60.0,
        "base_pressure": 4.5,
        "x": 480, "y": 200
    },
    "zone_2a": {
        "id": "zone_2a",
        "name": "Zone 2A - West Sector Feed",
        "type": "zone",
        "parent": "zone_2",
        "base_flow": 70.0,
        "base_pressure": 4.4,
        "x": 480, "y": 300
    },
    "zone_2b": {
        "id": "zone_2b",
        "name": "Zone 2B - South Sector Feed",
        "type": "zone",
        "parent": "zone_2",
        "base_flow": 60.0,
        "base_pressure": 4.5,
        "x": 480, "y": 400
    },
    "sundarapuram": {
        "id": "sundarapuram",
        "name": "Zone 1A1 - Sundarapuram",
        "type": "leaf",
        "parent": "zone_1a",
        "base_flow": 45.0,
        "base_pressure": 3.4,
        "x": 740, "y": 60
    },
    "gandhi_nagar": {
        "id": "gandhi_nagar",
        "name": "Zone 1A2 - Gandhi Nagar",
        "type": "leaf",
        "parent": "zone_1a",
        "base_flow": 40.0,
        "base_pressure": 3.3,
        "x": 740, "y": 140
    },
    "nehru_colony": {
        "id": "nehru_colony",
        "name": "Zone 1B1 - Nehru Colony",
        "type": "leaf",
        "parent": "zone_1b",
        "base_flow": 55.0,
        "base_pressure": 3.2,
        "x": 740, "y": 200
    },
    "shanti_nagar": {
        "id": "shanti_nagar",
        "name": "Zone 2A1 - Shanti Nagar",
        "type": "leaf",
        "parent": "zone_2a",
        "base_flow": 35.0,
        "base_pressure": 3.3,
        "x": 740, "y": 300
    },
    "rajendra_nagar": {
        "id": "rajendra_nagar",
        "name": "Zone 2B1 - Rajendra Nagar",
        "type": "leaf",
        "parent": "zone_2b",
        "base_flow": 55.0,
        "base_pressure": 3.1,
        "x": 740, "y": 400
    }
}

# --- GLOBAL SIMULATION STATE ---
sim_time = 0  # minutes from midnight (0 to 1439)
simulated_leaks: Dict[str, bool] = {}  # Dynamic leaks injected via POST
history_length = 50
# Holds history of deviations for rolling z-score: node_id -> list of dicts {"flow_dev": float, "pressure_dev": float}
node_baseline_deviations: Dict[str, List[Dict[str, float]]] = {node_id: [] for node_id in NODES}
# Holds client-facing readings history (for Recharts plotting): node_id -> list of dicts {"timestamp": str, "flow": float, "pressure": float, "is_anomaly": bool}
node_readings_history: Dict[str, List[Dict]] = {node_id: [] for node_id in NODES}

# Rate constants
WATER_COST_PER_LITER = 0.05  # ₹0.05 per Liter (₹50 per 1000L)

def get_diurnal_multiplier(minutes: int) -> float:
    """Returns a diurnal factor representing water consumption curves: peak in morning and evening."""
    hour = minutes / 60.0
    # Peak 1: 6am - 9am (centered at 7:30)
    peak_morning = math.exp(-((hour - 7.5) / 1.5) ** 2)
    # Peak 2: 6pm - 9pm (centered at 19:30)
    peak_evening = math.exp(-((hour - 19.5) / 1.5) ** 2)
    # Overnight low: 1am - 4am
    base = 0.25
    return base + 0.75 * max(peak_morning, peak_evening)

def generate_sensor_readings(minutes: int, inject_anomalies: bool = True) -> Dict[str, Dict[str, float]]:
    """Generates the absolute flow and pressure readings for all nodes at a given simulated time."""
    hour = minutes / 60.0
    diurnal = get_diurnal_multiplier(minutes)
    
    # 1. Generate Leaf flows
    leaf_flows = {}
    leaf_pressures = {}
    
    for nid, node in NODES.items():
        if node["type"] != "leaf":
            continue
            
        base_f = node["base_flow"]
        base_p = node["base_pressure"]
        
        # Add normal diurnal variation and small noise
        flow = base_f * diurnal + random.gauss(0, 0.5)
        # Pressure decreases as flow increases
        pressure = base_p - 0.005 * flow + random.gauss(0, 0.05)
        
        # Inject Dynamic anomalies
        if inject_anomalies:
            # Dynamic simulated leak
            if simulated_leaks.get(nid, False):
                flow += 15.0  # Simulated leak flow spike
                pressure -= 1.3  # Simulated leak pressure drop
                
        leaf_flows[nid] = max(0.1, flow)
        leaf_pressures[nid] = max(0.1, pressure)
        
    # 2. Propagate flows up the tree (Parent flow = sum(children flows) + transmission loss)
    flows = leaf_flows.copy()
    pressures = leaf_pressures.copy()
    
    # Bottom-up propagation (Level 2: zone_1a, zone_1b, zone_2a, zone_2b)
    # Parents:
    # zone_1a -> sundarapuram, gandhi_nagar
    # zone_1b -> nehru_colony
    # zone_2a -> shanti_nagar
    # zone_2b -> rajendra_nagar
    
    for zone_id in ["zone_1a", "zone_1b", "zone_2a", "zone_2b"]:
        children = [nid for nid, nd in NODES.items() if nd["parent"] == zone_id]
        child_flow_sum = sum(flows[cid] for cid in children)
        # Add normal transmission loss
        trans_loss = 1.2 + 0.01 * child_flow_sum
        
        # If there is a leak in a child node, simulate the leak loss on the pipe segment
        # by adding the leak water loss to the parent flow (meaning it flows out of the parent but doesn't reach the child's sensor)
        extra_pipe_leak = 0.0
        for cid in children:
            if inject_anomalies:
                if simulated_leaks.get(cid, False):
                    extra_pipe_leak += 18.0  # 18 L/min leaked in pipe
                    
        flows[zone_id] = child_flow_sum + trans_loss + extra_pipe_leak + random.gauss(0, 0.4)
        
        # If the zone itself has a dynamic simulated leak
        if inject_anomalies and simulated_leaks.get(zone_id, False):
            flows[zone_id] += 20.0
            
        # Calculate pressure based on flow and parent
        parent_base_p = NODES[zone_id]["base_pressure"]
        pressures[zone_id] = parent_base_p - 0.004 * flows[zone_id] + random.gauss(0, 0.04)
        if inject_anomalies and simulated_leaks.get(zone_id, False):
            pressures[zone_id] -= 1.2
            
    # Bottom-up propagation (Level 1: zone_1, zone_2)
    # Parents:
    # zone_1 -> zone_1a, zone_1b
    # zone_2 -> zone_2a, zone_2b
    for zone_id in ["zone_1", "zone_2"]:
        children = [nid for nid, nd in NODES.items() if nd["parent"] == zone_id]
        child_flow_sum = sum(flows[cid] for cid in children)
        trans_loss = 2.0 + 0.015 * child_flow_sum
        
        # Add extra pipe leak if any child zone has a leak
        extra_pipe_leak = 0.0
        for cid in children:
            if inject_anomalies and simulated_leaks.get(cid, False):
                extra_pipe_leak += 18.0
                
        flows[zone_id] = child_flow_sum + trans_loss + extra_pipe_leak + random.gauss(0, 0.5)
        
        if inject_anomalies and simulated_leaks.get(zone_id, False):
            flows[zone_id] += 25.0
            
        parent_base_p = NODES[zone_id]["base_pressure"]
        pressures[zone_id] = parent_base_p - 0.003 * flows[zone_id] + random.gauss(0, 0.04)
        if inject_anomalies and simulated_leaks.get(zone_id, False):
            pressures[zone_id] -= 1.3
            
    # Root (reservoir)
    children = ["zone_1", "zone_2"]
    child_flow_sum = sum(flows[cid] for cid in children)
    trans_loss = 3.5 + 0.01 * child_flow_sum
    
    # Add extra pipe leaks for children
    extra_pipe_leak = 0.0
    for cid in children:
        if inject_anomalies and simulated_leaks.get(cid, False):
            extra_pipe_leak += 25.0
            
    flows["reservoir"] = child_flow_sum + trans_loss + extra_pipe_leak + random.gauss(0, 0.8)
    pressures["reservoir"] = NODES["reservoir"]["base_pressure"] - 0.001 * flows["reservoir"] + random.gauss(0, 0.03)
    
    if inject_anomalies and simulated_leaks.get("reservoir", False):
        flows["reservoir"] += 30.0
        pressures["reservoir"] -= 1.4

    result = {}
    for nid in NODES:
        result[nid] = {
            "flow": round(flows[nid], 2),
            "pressure": round(pressures[nid], 2)
        }
    return result

def init_historical_baselines():
    """Populates the history lists with normal (healthy) reading deviations to establish an baseline."""
    global sim_time
    # Generate 50 points of historical data, stepping back in 15 minute intervals
    temp_time = (sim_time - (history_length * 15)) % 1440
    
    for i in range(history_length):
        # Generate healthy readings (inject_anomalies=False)
        healthy = generate_sensor_readings(temp_time, inject_anomalies=False)
        
        # Calculate deviation from raw baseline
        for nid, val in healthy.items():
            diurnal = get_diurnal_multiplier(temp_time)
            node_base_f = NODES[nid]["base_flow"] * diurnal
            node_base_p = NODES[nid]["base_pressure"] - 0.004 * healthy[nid]["flow"] # estimated normal pressure
            
            flow_dev = val["flow"] - node_base_f
            pressure_dev = val["pressure"] - node_base_p
            
            node_baseline_deviations[nid].append({
                "flow_dev": flow_dev,
                "pressure_dev": pressure_dev
            })
            
            # Format timestamp for history
            h_hour = int(temp_time / 60)
            h_min = int(temp_time % 60)
            t_str = f"{h_hour:02d}:{h_min:02d}"
            
            node_readings_history[nid].append({
                "timestamp": t_str,
                "flow": val["flow"],
                "pressure": val["pressure"],
                "is_anomaly": False
            })
            
        temp_time = (temp_time + 15) % 1440

# Run initialization on startup
init_historical_baselines()

# --- ENDPOINTS ---

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.get("/network")
def get_network_topology():
    """Returns the nodes and links in the network for schematic visualization."""
    links = []
    mapped_nodes = []
    for nid, node in NODES.items():
        node_copy = node.copy()
        node_copy["name"] = PROFILES[active_profile].get(nid, node["name"])
        mapped_nodes.append(node_copy)
        if node["parent"]:
            links.append({
                "source": node["parent"],
                "target": nid,
                "id": f"{node['parent']}-{nid}"
            })
    return {
        "nodes": mapped_nodes,
        "links": links
    }

@app.get("/readings")
def get_readings():
    """
    Increments simulated clock, calculates flow and pressure readings,
    computes rolling z-score against healthy baselines, localizes leaks,
    and returns current readings along with historical data.
    """
    global sim_time
    
    # 1. Advance simulation clock by 15 minutes
    sim_time = (sim_time + 15) % 1440
    hour = sim_time / 60.0
    h_hour = int(hour)
    h_min = int(sim_time % 60)
    t_str = f"{h_hour:02d}:{h_min:02d}"
    
    # 2. Generate current readings (with active anomalies)
    current_readings = generate_sensor_readings(sim_time, inject_anomalies=True)
    
    # 3. Generate expected baseline readings for comparison
    expected_readings = generate_sensor_readings(sim_time, inject_anomalies=False)
    
    response_data = {}
    
    # 4. Anomaly detection per node using z-scores
    for nid, val in current_readings.items():
        flow = val["flow"]
        pressure = val["pressure"]
        
        # Calculate current deviation
        diurnal = get_diurnal_multiplier(sim_time)
        exp_flow = NODES[nid]["base_flow"] * diurnal
        exp_pressure = expected_readings[nid]["pressure"]
        
        flow_dev = flow - exp_flow
        pressure_dev = pressure - exp_pressure
        
        # Calculate mean and standard deviation of baseline history
        history = node_baseline_deviations[nid]
        flow_devs = [h["flow_dev"] for h in history]
        pressure_devs = [h["pressure_dev"] for h in history]
        
        mean_fd = sum(flow_devs) / len(flow_devs)
        mean_pd = sum(pressure_devs) / len(pressure_devs)
        
        std_fd = math.sqrt(sum((x - mean_fd) ** 2 for x in flow_devs) / len(flow_devs))
        std_pd = math.sqrt(sum((x - mean_pd) ** 2 for x in pressure_devs) / len(pressure_devs))
        
        # z-score calculation
        z_flow = (flow_dev - mean_fd) / (std_fd + 0.1)
        z_pressure = (pressure_dev - mean_pd) / (std_pd + 0.05)
        
        # Determine status and anomalies
        status = "healthy"
        anomaly = None
        
        # Leak signature: high flow deviation, low pressure deviation
        if z_flow > 3.0 and z_pressure < -2.5:
            status = "critical"
            # Calculate estimated leakage (difference between actual and expected)
            estimated_loss_lpm = max(1.0, flow - exp_flow)
            water_loss_lh = round(estimated_loss_lpm * 60, 2)
            revenue_loss_day = round(water_loss_lh * 24 * WATER_COST_PER_LITER, 2)
            confidence = min(99.0, round(60.0 + (abs(z_flow) + abs(z_pressure)) * 4.5, 1))
            
            anomaly = {
                "type": "Leak Suspected",
                "confidence": confidence,
                "water_loss": water_loss_lh,
                "revenue_loss": revenue_loss_day,
                "localized_pipe": None  # Will be populated during localization phase
            }
            
        # Illegal tapping: overnight activity (1am to 4am) with elevated flow z-score
        elif (1.0 <= hour <= 4.0) and z_flow > 2.5 and (nid == "shanti_nagar" or z_flow > 3.0):
            status = "warning"
            estimated_loss_lpm = max(1.0, flow - exp_flow)
            water_loss_lh = round(estimated_loss_lpm * 60, 2)
            revenue_loss_day = round(water_loss_lh * 24 * WATER_COST_PER_LITER, 2)
            confidence = min(99.0, round(65.0 + abs(z_flow) * 7.5, 1))
            
            anomaly = {
                "type": "Illegal Usage Suspected",
                "confidence": confidence,
                "water_loss": water_loss_lh,
                "revenue_loss": revenue_loss_day,
                "localized_pipe": None
            }
            
        # Sensor Fault: high discrepancy or values out of bounds (flow changes but z-pressure unaffected, etc.)
        elif abs(z_flow) > 5.0 and abs(z_pressure) < 0.5:
            status = "warning"
            confidence = min(95.0, round(70.0 + abs(z_flow) * 4.0, 1))
            anomaly = {
                "type": "Sensor Fault",
                "confidence": confidence,
                "water_loss": 0.0,
                "revenue_loss": 0.0,
                "localized_pipe": None
            }
            
        # If it is dynamic simulated leak, ensure it gets classified as Leak Suspected
        if simulated_leaks.get(nid, False) and not anomaly:
            status = "critical"
            estimated_loss_lpm = max(1.0, flow - exp_flow)
            water_loss_lh = round(estimated_loss_lpm * 60, 2)
            revenue_loss_day = round(water_loss_lh * 24 * WATER_COST_PER_LITER, 2)
            anomaly = {
                "type": "Leak Suspected",
                "confidence": 92.5,
                "water_loss": water_loss_lh,
                "revenue_loss": revenue_loss_day,
                "localized_pipe": None
            }
            
        response_data[nid] = {
            "id": nid,
            "name": PROFILES[active_profile].get(nid, NODES[nid]["name"]),
            "flow": flow,
            "pressure": pressure,
            "flow_z": round(z_flow, 2),
            "pressure_z": round(z_pressure, 2),
            "status": status,
            "anomaly": anomaly,
            "expected_flow": round(exp_flow, 2),
            "expected_pressure": round(exp_pressure, 2)
        }
        
        # 5. Append to history for rolling z-score (only if healthy, to keep baseline unpolluted)
        if status == "healthy":
            node_baseline_deviations[nid].append({
                "flow_dev": flow_dev,
                "pressure_dev": pressure_dev
            })
            if len(node_baseline_deviations[nid]) > history_length:
                node_baseline_deviations[nid].pop(0)
        else:
            # If anomalous, append expected deviation (noise-only) to keep baseline moving
            node_baseline_deviations[nid].append({
                "flow_dev": random.gauss(0, 0.3),
                "pressure_dev": random.gauss(0, 0.03)
            })
            if len(node_baseline_deviations[nid]) > history_length:
                node_baseline_deviations[nid].pop(0)
                
    # 6. Leak localization
    # Check each node that is flagged with an anomaly.
    # If a leaf node is flagged with a leak, compare its parent's flow with the sum of children's flows.
    # The difference represents pipe segment loss.
    for nid, data in response_data.items():
        if data["anomaly"] and data["anomaly"]["type"] == "Leak Suspected":
            parent_id = NODES[nid]["parent"]
            if parent_id:
                # Calculate parent flow vs children flows
                parent_flow = response_data[parent_id]["flow"]
                children_ids = [c for c, nd in NODES.items() if nd["parent"] == parent_id]
                children_flow_sum = sum(response_data[cid]["flow"] for cid in children_ids)
                
                mismatch = parent_flow - children_flow_sum
                
                # If there's a significant mismatch (> 5.0 L/min), localize the leak to this child's pipe segment
                if mismatch > 4.0:
                    data["anomaly"]["localized_pipe"] = f"{parent_id}-{nid}"
                    # Update status of this segment
                    data["status"] = "critical"
                    # Add water loss to the anomaly representation if needed
                    pipe_loss_lh = round(mismatch * 60, 2)
                    data["anomaly"]["water_loss"] = pipe_loss_lh
                    data["anomaly"]["revenue_loss"] = round(pipe_loss_lh * 24 * WATER_COST_PER_LITER, 2)

    # 7. Maintain client-facing readings history (for graphs)
    for nid in NODES:
        is_anom = response_data[nid]["status"] != "healthy"
        node_readings_history[nid].append({
            "timestamp": t_str,
            "flow": response_data[nid]["flow"],
            "pressure": response_data[nid]["pressure"],
            "expected_flow": response_data[nid]["expected_flow"],
            "expected_pressure": response_data[nid]["expected_pressure"],
            "is_anomaly": is_anom,
            "status": response_data[nid]["status"]
        })
        if len(node_readings_history[nid]) > 30:
            node_readings_history[nid].pop(0)
            
        # Include history in node data
        response_data[nid]["history"] = node_readings_history[nid]
        
    return {
        "timestamp": t_str,
        "sim_time": sim_time,
        "readings": response_data
    }

class SimulateLeakRequest(BaseModel):
    node_id: Optional[str] = None

@app.post("/simulate-leak")
def simulate_leak(req: Optional[SimulateLeakRequest] = Body(None)):
    """
    Injects a leak anomaly (flow spike and pressure drop) into a random healthy node
    (or a specific node_id if provided).
    """
    node_id = req.node_id if req else None
    
    # Exclude source node and permanent anomaly nodes from random selection
    excluded = ["reservoir", "sundarapuram", "shanti_nagar"]
    
    # Filter healthy nodes
    eligible = [nid for nid in NODES if nid not in excluded and not simulated_leaks.get(nid, False)]
    
    if not eligible and not node_id:
        raise HTTPException(status_code=400, detail="All eligible nodes already have active leaks.")
        
    target_node = node_id
    if not target_node:
        target_node = random.choice(eligible)
    elif target_node not in NODES:
        raise HTTPException(status_code=404, detail=f"Node {target_node} not found.")
        
    simulated_leaks[target_node] = True
    return {
        "status": "success",
        "message": f"Leak simulated successfully on node: {NODES[target_node]['name']}",
        "node_id": target_node
    }

@app.post("/reset")
def reset_simulation():
    """Resets simulated leaks."""
    global simulated_leaks, sim_time
    simulated_leaks.clear()
    sim_time = 0
    return {"status": "success", "message": "Simulation reset successfully."}

class ProfileRequest(BaseModel):
    profile: str

@app.post("/set-profile")
def set_profile(req: ProfileRequest):
    """Sets the active network name profile (default, chennai, coimbatore, madurai)."""
    global active_profile
    if req.profile not in PROFILES:
        raise HTTPException(status_code=400, detail="Invalid profile name.")
    active_profile = req.profile
    return {"status": "success", "profile": active_profile}
