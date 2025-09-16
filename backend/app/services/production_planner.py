"""
Production planning and scheduling system for advanced box manufacturing.
Handles batch optimization, resource allocation, and scheduling algorithms.
"""
import math
from typing import Dict, List, Tuple, Optional, Any
from dataclasses import dataclass, field
from enum import Enum
from datetime import datetime, timedelta
import uuid

from .advanced_box import ManufacturingSequence, ManufacturingStage
from ..schemas.box import BoxGenerationRequest


class ProductionStatus(str, Enum):
    """Production order statuses."""
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    ON_HOLD = "on_hold"


class ResourceType(str, Enum):
    """Types of manufacturing resources."""
    LASER_CUTTER = "laser_cutter"
    OPERATOR = "operator"
    MATERIAL = "material"
    WORKSPACE = "workspace"
    QUALITY_INSPECTOR = "quality_inspector"


class Priority(int, Enum):
    """Priority levels for production orders."""
    RUSH = 1
    HIGH = 2
    NORMAL = 3
    LOW = 4
    BATCH = 5


@dataclass
class Resource:
    """Manufacturing resource definition."""
    resource_id: str
    resource_type: ResourceType
    capacity: float  # units per hour
    availability_start: datetime
    availability_end: datetime
    current_load: float = 0.0
    maintenance_windows: List[Tuple[datetime, datetime]] = field(default_factory=list)
    cost_per_hour: float = 0.0


@dataclass
class ProductionOrder:
    """Production order with all requirements and constraints."""
    order_id: str
    customer_id: str
    box_request: BoxGenerationRequest
    manufacturing_sequence: ManufacturingSequence
    batch_size: int
    priority: Priority
    due_date: Optional[datetime] = None
    estimated_duration: float = 0.0  # minutes
    resource_requirements: Dict[ResourceType, float] = field(default_factory=dict)
    dependencies: List[str] = field(default_factory=list)
    status: ProductionStatus = ProductionStatus.SCHEDULED
    created_at: datetime = field(default_factory=datetime.now)
    scheduled_start: Optional[datetime] = None
    scheduled_end: Optional[datetime] = None
    actual_start: Optional[datetime] = None
    actual_end: Optional[datetime] = None


@dataclass
class ProductionSchedule:
    """Complete production schedule with resource allocation."""
    schedule_id: str
    orders: List[ProductionOrder]
    resource_allocations: Dict[str, List[Tuple[datetime, datetime, str]]]
    total_makespan: float  # Total time to complete all orders
    resource_utilization: Dict[str, float]
    generated_at: datetime = field(default_factory=datetime.now)


class ProductionPlannerService:
    """
    Production planning and scheduling service for advanced box manufacturing.
    Implements various scheduling algorithms and optimization strategies.
    """

    def __init__(self):
        self.resources: Dict[str, Resource] = {}
        self.active_orders: Dict[str, ProductionOrder] = {}
        self.scheduling_horizon = timedelta(days=30)  # 30-day planning horizon

    def add_resource(self, resource: Resource) -> None:
        """Add a manufacturing resource to the system."""
        self.resources[resource.resource_id] = resource

    def create_production_order(self, customer_id: str, box_request: BoxGenerationRequest,
                              manufacturing_sequence: ManufacturingSequence,
                              batch_size: int = 1, priority: Priority = Priority.NORMAL,
                              due_date: Optional[datetime] = None) -> ProductionOrder:
        """Create a new production order."""
        order_id = str(uuid.uuid4())[:8]

        # Calculate resource requirements
        resource_requirements = self._calculate_resource_requirements(
            manufacturing_sequence, batch_size
        )

        # Estimate total duration
        estimated_duration = self._estimate_production_duration(
            manufacturing_sequence, batch_size, resource_requirements
        )

        order = ProductionOrder(
            order_id=order_id,
            customer_id=customer_id,
            box_request=box_request,
            manufacturing_sequence=manufacturing_sequence,
            batch_size=batch_size,
            priority=priority,
            due_date=due_date,
            estimated_duration=estimated_duration,
            resource_requirements=resource_requirements
        )

        self.active_orders[order_id] = order
        return order

    def generate_schedule(self, scheduling_algorithm: str = "priority_first") -> ProductionSchedule:
        """
        Generate optimized production schedule using specified algorithm.
        """
        schedule_id = str(uuid.uuid4())[:8]

        if scheduling_algorithm == "priority_first":
            schedule = self._priority_first_scheduling()
        elif scheduling_algorithm == "earliest_due_date":
            schedule = self._earliest_due_date_scheduling()
        elif scheduling_algorithm == "shortest_processing_time":
            schedule = self._shortest_processing_time_scheduling()
        elif scheduling_algorithm == "genetic_algorithm":
            schedule = self._genetic_algorithm_scheduling()
        else:
            schedule = self._priority_first_scheduling()  # Default

        schedule.schedule_id = schedule_id
        return schedule

    def optimize_batch_sizes(self, orders: List[ProductionOrder]) -> Dict[str, int]:
        """
        Optimize batch sizes for a set of orders to minimize total cost.
        """
        optimized_batches = {}

        for order in orders:
            # Calculate optimal batch size based on setup costs and holding costs
            setup_cost = 50.0  # Fixed setup cost
            unit_cost = 5.0    # Cost per unit
            holding_cost_rate = 0.02  # 2% of unit cost per day

            # Wilson's Economic Order Quantity formula adaptation
            demand_rate = order.batch_size / 30  # units per day
            optimal_batch = math.sqrt(
                (2 * demand_rate * setup_cost) / (unit_cost * holding_cost_rate)
            )

            # Round to practical batch sizes
            if optimal_batch < 5:
                optimized_batch = max(1, order.batch_size)
            elif optimal_batch < 20:
                optimized_batch = 5 * round(optimal_batch / 5)
            else:
                optimized_batch = 10 * round(optimal_batch / 10)

            optimized_batches[order.order_id] = int(optimized_batch)

        return optimized_batches

    def calculate_resource_utilization(self, schedule: ProductionSchedule,
                                     time_window: timedelta) -> Dict[str, float]:
        """Calculate resource utilization rates for the given schedule."""
        utilization = {}

        for resource_id, resource in self.resources.items():
            total_capacity = time_window.total_seconds() / 3600 * resource.capacity
            allocated_time = 0.0

            if resource_id in schedule.resource_allocations:
                for start_time, end_time, _ in schedule.resource_allocations[resource_id]:
                    duration = (end_time - start_time).total_seconds() / 3600
                    allocated_time += duration

            utilization[resource_id] = allocated_time / total_capacity if total_capacity > 0 else 0.0

        return utilization

    def identify_bottlenecks(self, schedule: ProductionSchedule) -> List[Dict[str, Any]]:
        """Identify production bottlenecks in the schedule."""
        bottlenecks = []
        utilization = self.calculate_resource_utilization(schedule, self.scheduling_horizon)

        for resource_id, util_rate in utilization.items():
            if util_rate > 0.85:  # Over 85% utilization indicates bottleneck
                resource = self.resources[resource_id]
                bottlenecks.append({
                    "resource_id": resource_id,
                    "resource_type": resource.resource_type.value,
                    "utilization_rate": util_rate,
                    "severity": "high" if util_rate > 0.95 else "medium",
                    "recommendations": self._generate_bottleneck_recommendations(resource_id, util_rate)
                })

        return bottlenecks

    def update_order_status(self, order_id: str, new_status: ProductionStatus,
                           actual_time: Optional[datetime] = None) -> bool:
        """Update the status of a production order."""
        if order_id not in self.active_orders:
            return False

        order = self.active_orders[order_id]
        order.status = new_status

        if new_status == ProductionStatus.IN_PROGRESS and actual_time:
            order.actual_start = actual_time
        elif new_status == ProductionStatus.COMPLETED and actual_time:
            order.actual_end = actual_time

        return True

    def generate_production_report(self, schedule: ProductionSchedule) -> Dict[str, Any]:
        """Generate comprehensive production report."""
        completed_orders = [o for o in schedule.orders if o.status == ProductionStatus.COMPLETED]
        in_progress_orders = [o for o in schedule.orders if o.status == ProductionStatus.IN_PROGRESS]
        scheduled_orders = [o for o in schedule.orders if o.status == ProductionStatus.SCHEDULED]

        # Calculate performance metrics
        on_time_deliveries = sum(1 for o in completed_orders
                               if o.due_date and o.actual_end and o.actual_end <= o.due_date)
        total_completed = len(completed_orders)
        on_time_rate = on_time_deliveries / total_completed if total_completed > 0 else 0

        # Calculate average cycle times
        cycle_times = []
        for order in completed_orders:
            if order.actual_start and order.actual_end:
                cycle_time = (order.actual_end - order.actual_start).total_seconds() / 60
                cycle_times.append(cycle_time)

        avg_cycle_time = sum(cycle_times) / len(cycle_times) if cycle_times else 0

        # Resource utilization
        utilization = self.calculate_resource_utilization(schedule, self.scheduling_horizon)

        return {
            "schedule_summary": {
                "total_orders": len(schedule.orders),
                "completed_orders": len(completed_orders),
                "in_progress_orders": len(in_progress_orders),
                "scheduled_orders": len(scheduled_orders),
                "total_makespan": schedule.total_makespan
            },
            "performance_metrics": {
                "on_time_delivery_rate": round(on_time_rate * 100, 1),
                "average_cycle_time": round(avg_cycle_time, 1),
                "schedule_efficiency": self._calculate_schedule_efficiency(schedule)
            },
            "resource_utilization": {k: round(v * 100, 1) for k, v in utilization.items()},
            "bottlenecks": self.identify_bottlenecks(schedule),
            "recommendations": self._generate_schedule_recommendations(schedule)
        }

    # Private methods for scheduling algorithms

    def _priority_first_scheduling(self) -> ProductionSchedule:
        """Implement priority-first scheduling algorithm."""
        orders = sorted(self.active_orders.values(), key=lambda x: (x.priority.value, x.created_at))
        schedule = ProductionSchedule(
            schedule_id="",
            orders=orders,
            resource_allocations={},
            total_makespan=0.0,
            resource_utilization={}
        )

        current_time = datetime.now()
        resource_availability = {rid: current_time for rid in self.resources.keys()}

        for order in orders:
            # Find earliest available time for all required resources
            earliest_start = self._find_earliest_available_time(
                order.resource_requirements, resource_availability, order.estimated_duration
            )

            order.scheduled_start = earliest_start
            order.scheduled_end = earliest_start + timedelta(minutes=order.estimated_duration)

            # Update resource availability
            self._update_resource_availability(
                resource_availability, order.resource_requirements,
                earliest_start, order.estimated_duration
            )

        schedule.total_makespan = self._calculate_makespan(orders)
        schedule.resource_utilization = self.calculate_resource_utilization(schedule, self.scheduling_horizon)

        return schedule

    def _earliest_due_date_scheduling(self) -> ProductionSchedule:
        """Implement earliest due date scheduling algorithm."""
        orders = [o for o in self.active_orders.values() if o.due_date]
        orders.sort(key=lambda x: x.due_date)

        # Add orders without due dates at the end
        orders_no_due_date = [o for o in self.active_orders.values() if not o.due_date]
        orders_no_due_date.sort(key=lambda x: x.priority.value)
        orders.extend(orders_no_due_date)

        # Apply similar scheduling logic as priority-first
        return self._apply_scheduling_logic(orders)

    def _shortest_processing_time_scheduling(self) -> ProductionSchedule:
        """Implement shortest processing time scheduling algorithm."""
        orders = sorted(self.active_orders.values(), key=lambda x: x.estimated_duration)
        return self._apply_scheduling_logic(orders)

    def _genetic_algorithm_scheduling(self) -> ProductionSchedule:
        """Implement genetic algorithm for schedule optimization."""
        # This is a simplified version - a full GA would be more complex
        orders = list(self.active_orders.values())

        # Generate multiple random schedules and select the best
        best_schedule = None
        best_makespan = float('inf')

        for _ in range(20):  # 20 generations
            import random
            random.shuffle(orders)
            schedule = self._apply_scheduling_logic(orders)

            if schedule.total_makespan < best_makespan:
                best_makespan = schedule.total_makespan
                best_schedule = schedule

        return best_schedule or self._priority_first_scheduling()

    def _apply_scheduling_logic(self, orders: List[ProductionOrder]) -> ProductionSchedule:
        """Apply scheduling logic to a list of orders."""
        schedule = ProductionSchedule(
            schedule_id="",
            orders=orders,
            resource_allocations={},
            total_makespan=0.0,
            resource_utilization={}
        )

        current_time = datetime.now()
        resource_availability = {rid: current_time for rid in self.resources.keys()}

        for order in orders:
            earliest_start = self._find_earliest_available_time(
                order.resource_requirements, resource_availability, order.estimated_duration
            )

            order.scheduled_start = earliest_start
            order.scheduled_end = earliest_start + timedelta(minutes=order.estimated_duration)

            self._update_resource_availability(
                resource_availability, order.resource_requirements,
                earliest_start, order.estimated_duration
            )

        schedule.total_makespan = self._calculate_makespan(orders)
        schedule.resource_utilization = self.calculate_resource_utilization(schedule, self.scheduling_horizon)

        return schedule

    def _calculate_resource_requirements(self, sequence: ManufacturingSequence,
                                       batch_size: int) -> Dict[ResourceType, float]:
        """Calculate resource requirements for a manufacturing sequence."""
        requirements = {}

        # Base requirements per unit
        base_requirements = {
            ResourceType.LASER_CUTTER: 30,  # minutes
            ResourceType.OPERATOR: 45,      # minutes
            ResourceType.WORKSPACE: 60,     # minutes
            ResourceType.QUALITY_INSPECTOR: 10  # minutes
        }

        # Scale by batch size with efficiency factors
        for resource_type, base_time in base_requirements.items():
            if batch_size == 1:
                efficiency = 1.0
            elif batch_size <= 5:
                efficiency = 0.9
            elif batch_size <= 10:
                efficiency = 0.8
            else:
                efficiency = 0.75

            requirements[resource_type] = base_time * batch_size * efficiency

        return requirements

    def _estimate_production_duration(self, sequence: ManufacturingSequence, batch_size: int,
                                    resource_requirements: Dict[ResourceType, float]) -> float:
        """Estimate total production duration including setup and changeover times."""
        base_duration = sequence.total_time_estimate * batch_size
        setup_time = sequence.setup_time

        # Add changeover times between stages
        changeover_time = len(sequence.stages) * 5  # 5 minutes per stage changeover

        return base_duration + setup_time + changeover_time

    def _find_earliest_available_time(self, requirements: Dict[ResourceType, float],
                                    availability: Dict[str, datetime],
                                    duration: float) -> datetime:
        """Find the earliest time when all required resources are available."""
        required_resource_ids = []

        for resource_type, _ in requirements.items():
            # Find resources of the required type
            matching_resources = [rid for rid, r in self.resources.items()
                                if r.resource_type == resource_type]
            if matching_resources:
                required_resource_ids.append(matching_resources[0])  # Simplified: take first available

        if not required_resource_ids:
            return datetime.now()

        # Return the latest availability time among all required resources
        return max(availability[rid] for rid in required_resource_ids)

    def _update_resource_availability(self, availability: Dict[str, datetime],
                                    requirements: Dict[ResourceType, float],
                                    start_time: datetime, duration: float) -> None:
        """Update resource availability after scheduling an order."""
        end_time = start_time + timedelta(minutes=duration)

        for resource_type, _ in requirements.items():
            matching_resources = [rid for rid, r in self.resources.items()
                                if r.resource_type == resource_type]
            for rid in matching_resources:
                availability[rid] = max(availability[rid], end_time)

    def _calculate_makespan(self, orders: List[ProductionOrder]) -> float:
        """Calculate the total makespan (time to complete all orders)."""
        if not orders:
            return 0.0

        earliest_start = min(o.scheduled_start for o in orders if o.scheduled_start)
        latest_end = max(o.scheduled_end for o in orders if o.scheduled_end)

        if earliest_start and latest_end:
            return (latest_end - earliest_start).total_seconds() / 60
        return 0.0

    def _generate_bottleneck_recommendations(self, resource_id: str, utilization: float) -> List[str]:
        """Generate recommendations for addressing bottlenecks."""
        recommendations = []

        if utilization > 0.95:
            recommendations.append("Consider adding additional capacity for this resource")
            recommendations.append("Review maintenance schedules to maximize availability")
            recommendations.append("Implement preventive maintenance to avoid unplanned downtime")

        if utilization > 0.85:
            recommendations.append("Monitor this resource closely for potential delays")
            recommendations.append("Consider cross-training operators for flexibility")
            recommendations.append("Review batch sizes to improve resource efficiency")

        return recommendations

    def _calculate_schedule_efficiency(self, schedule: ProductionSchedule) -> float:
        """Calculate overall schedule efficiency score."""
        if not schedule.orders:
            return 0.0

        # Calculate based on resource utilization and schedule compactness
        avg_utilization = sum(schedule.resource_utilization.values()) / len(schedule.resource_utilization)

        # Penalize for excessive makespan
        ideal_makespan = sum(o.estimated_duration for o in schedule.orders)
        makespan_efficiency = ideal_makespan / schedule.total_makespan if schedule.total_makespan > 0 else 0

        # Combine metrics
        efficiency = (avg_utilization * 0.6 + makespan_efficiency * 0.4) * 100
        return round(min(efficiency, 100), 1)

    def _generate_schedule_recommendations(self, schedule: ProductionSchedule) -> List[str]:
        """Generate recommendations for schedule improvement."""
        recommendations = []

        # Check for low utilization
        avg_utilization = sum(schedule.resource_utilization.values()) / len(schedule.resource_utilization)
        if avg_utilization < 0.6:
            recommendations.append("Overall resource utilization is low - consider consolidating orders")

        # Check for bottlenecks
        bottlenecks = self.identify_bottlenecks(schedule)
        if bottlenecks:
            recommendations.append(f"Address {len(bottlenecks)} identified bottleneck(s)")

        # Check for rush orders
        rush_orders = [o for o in schedule.orders if o.priority == Priority.RUSH]
        if rush_orders:
            recommendations.append(f"Monitor {len(rush_orders)} rush order(s) for on-time delivery")

        return recommendations