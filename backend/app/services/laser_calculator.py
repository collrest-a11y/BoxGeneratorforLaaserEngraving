"""
Laser parameter calculation service with comprehensive algorithms.
"""
import math
from typing import Optional, List, Tuple, Dict, Any
from dataclasses import dataclass
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, or_, func
from ..models.material import (
    Material, CuttingParameter, EngravingParameter,
    LaserMachine, MaterialCalibration
)
from ..schemas.material import (
    CalculationRequest, CalculationResponse, OptimizationTarget, EdgeQuality
)


@dataclass
class MaterialProperties:
    """Data class for material thermal and optical properties."""
    density: float  # kg/m³
    melting_point: float  # °C
    thermal_conductivity: float  # W/m·K
    specific_heat: float  # J/kg·K
    absorption_coefficient: float  # 0-1
    reflectivity: float  # 0-1
    vaporization_temperature: float  # °C


@dataclass
class LaserBeamProperties:
    """Data class for laser beam characteristics."""
    wavelength: float  # nm
    max_power: float  # watts
    beam_diameter: float  # mm
    beam_quality: float = 1.2  # M² factor
    focus_depth: float = 0.1  # mm


@dataclass
class CuttingResult:
    """Result of cutting parameter calculation."""
    power_percent: float
    speed_mm_min: float
    passes: int
    kerf_width: float
    kerf_compensation: float
    estimated_time: float
    quality_score: float
    confidence: float
    warnings: List[str]
    recommendations: List[str]


@dataclass
class EngravingResult:
    """Result of engraving parameter calculation."""
    power_percent: float
    speed_mm_min: float
    passes: int
    line_spacing: float
    overlap_percent: float
    estimated_time: float
    quality_score: float
    confidence: float
    warnings: List[str]
    recommendations: List[str]


class LaserCalculatorService:
    """
    Comprehensive laser parameter calculation service.

    Provides scientifically accurate laser cutting and engraving parameter
    calculations based on material properties, laser specifications, and
    optimization targets.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

        # Physical constants
        self.STEFAN_BOLTZMANN = 5.67e-8  # W/m²·K⁴
        self.ROOM_TEMPERATURE = 20.0  # °C

        # Default laser properties (can be overridden with machine data)
        self.default_laser = LaserBeamProperties(
            wavelength=10600,  # CO2 laser
            max_power=100,     # watts
            beam_diameter=0.2, # mm
            beam_quality=1.2,
            focus_depth=0.1
        )

    async def calculate_parameters(
        self,
        request: CalculationRequest,
        user_id: Optional[int] = None
    ) -> CalculationResponse:
        """
        Calculate optimal laser parameters for the given request.

        Args:
            request: Calculation request with material, thickness, and preferences
            user_id: Optional user ID for personalized recommendations

        Returns:
            CalculationResponse with optimized parameters and predictions
        """
        # Load material data
        material = await self._get_material(request.material_id)
        if not material:
            raise ValueError(f"Material with ID {request.material_id} not found")

        # Load laser machine data if specified
        laser_props = self.default_laser
        if request.machine_id:
            machine = await self._get_laser_machine(request.machine_id)
            if machine:
                laser_props = LaserBeamProperties(
                    wavelength=machine.wavelength,
                    max_power=machine.max_power,
                    beam_diameter=machine.beam_diameter
                )

        # Get material properties
        mat_props = self._extract_material_properties(material)

        # Calculate parameters based on operation type
        if request.operation_type.lower() == "cutting":
            result = await self._calculate_cutting_parameters(
                material, mat_props, laser_props, request.thickness,
                request.quality_priority, user_id
            )

            return CalculationResponse(
                material_name=material.name,
                thickness=request.thickness,
                operation_type="cutting",
                power_percent=result.power_percent,
                speed_mm_min=result.speed_mm_min,
                passes=result.passes,
                kerf_width=result.kerf_width,
                kerf_compensation=result.kerf_compensation,
                estimated_time=result.estimated_time,
                quality_score=result.quality_score,
                confidence=result.confidence,
                warnings=result.warnings,
                recommendations=result.recommendations
            )

        elif request.operation_type.lower() == "engraving":
            if not request.target_depth:
                raise ValueError("Target depth required for engraving operations")

            result = await self._calculate_engraving_parameters(
                material, mat_props, laser_props, request.thickness,
                request.target_depth, request.quality_priority, user_id
            )

            return CalculationResponse(
                material_name=material.name,
                thickness=request.thickness,
                operation_type="engraving",
                power_percent=result.power_percent,
                speed_mm_min=result.speed_mm_min,
                passes=result.passes,
                line_spacing=result.line_spacing,
                overlap_percent=result.overlap_percent,
                estimated_time=result.estimated_time,
                quality_score=result.quality_score,
                confidence=result.confidence,
                warnings=result.warnings,
                recommendations=result.recommendations
            )
        else:
            raise ValueError(f"Unknown operation type: {request.operation_type}")

    async def _calculate_cutting_parameters(
        self,
        material: Material,
        mat_props: MaterialProperties,
        laser_props: LaserBeamProperties,
        thickness: float,
        quality_priority: OptimizationTarget,
        user_id: Optional[int] = None
    ) -> CuttingResult:
        """Calculate optimal cutting parameters."""

        # Get existing parameters for interpolation
        existing_params = await self._get_cutting_parameters(material.id, thickness)

        if existing_params:
            # Use interpolated parameters as base
            base_power, base_speed, kerf_width = self._interpolate_cutting_parameters(
                existing_params, thickness
            )
            confidence = 0.9  # High confidence from database
        else:
            # Calculate from material properties
            base_power, base_speed, kerf_width = self._calculate_cutting_from_physics(
                mat_props, laser_props, thickness
            )
            confidence = 0.6  # Lower confidence from physics calculation

        # Optimize based on quality priority
        power, speed, passes = self._optimize_cutting_parameters(
            base_power, base_speed, quality_priority, thickness
        )

        # Calculate kerf compensation
        kerf_compensation = self._calculate_kerf_compensation(
            kerf_width, material.category
        )

        # Estimate cutting time (simplified for 100mm perimeter)
        perimeter = 100  # mm
        estimated_time = self._estimate_cutting_time(perimeter, speed, passes)

        # Calculate quality score
        quality_score = self._predict_cutting_quality(
            power, speed, thickness, mat_props, quality_priority
        )

        # Generate warnings and recommendations
        warnings, recommendations = self._generate_cutting_advice(
            power, speed, thickness, material, quality_score
        )

        return CuttingResult(
            power_percent=power,
            speed_mm_min=speed,
            passes=passes,
            kerf_width=kerf_width,
            kerf_compensation=kerf_compensation,
            estimated_time=estimated_time,
            quality_score=quality_score,
            confidence=confidence,
            warnings=warnings,
            recommendations=recommendations
        )

    async def _calculate_engraving_parameters(
        self,
        material: Material,
        mat_props: MaterialProperties,
        laser_props: LaserBeamProperties,
        thickness: float,
        target_depth: float,
        quality_priority: OptimizationTarget,
        user_id: Optional[int] = None
    ) -> EngravingResult:
        """Calculate optimal engraving parameters."""

        # Get existing parameters for interpolation
        existing_params = await self._get_engraving_parameters(material.id, target_depth)

        if existing_params:
            # Use interpolated parameters as base
            base_power, base_speed, line_spacing = self._interpolate_engraving_parameters(
                existing_params, target_depth
            )
            confidence = 0.9  # High confidence from database
        else:
            # Calculate from material properties and target depth
            base_power, base_speed, line_spacing = self._calculate_engraving_from_physics(
                mat_props, laser_props, target_depth
            )
            confidence = 0.6  # Lower confidence from physics calculation

        # Optimize based on quality priority
        power, speed, passes = self._optimize_engraving_parameters(
            base_power, base_speed, quality_priority, target_depth
        )

        # Calculate overlap percentage
        overlap_percent = self._calculate_overlap_percentage(
            line_spacing, laser_props.beam_diameter, quality_priority
        )

        # Estimate engraving time (for 100mm² area)
        area = 100  # mm²
        estimated_time = self._estimate_engraving_time(
            area, speed, line_spacing, passes
        )

        # Calculate quality score
        quality_score = self._predict_engraving_quality(
            power, speed, line_spacing, target_depth, mat_props, quality_priority
        )

        # Generate warnings and recommendations
        warnings, recommendations = self._generate_engraving_advice(
            power, speed, target_depth, thickness, material, quality_score
        )

        return EngravingResult(
            power_percent=power,
            speed_mm_min=speed,
            passes=passes,
            line_spacing=line_spacing,
            overlap_percent=overlap_percent,
            estimated_time=estimated_time,
            quality_score=quality_score,
            confidence=confidence,
            warnings=warnings,
            recommendations=recommendations
        )

    def _calculate_cutting_from_physics(
        self,
        mat_props: MaterialProperties,
        laser_props: LaserBeamProperties,
        thickness: float
    ) -> Tuple[float, float, float]:
        """
        Calculate cutting parameters using physics-based models.

        Based on heat transfer equations and material vaporization.
        """
        # Calculate power density required for vaporization
        # Q = ρ * c * ΔT * V + ρ * L_v * V
        density = mat_props.density  # kg/m³
        specific_heat = mat_props.specific_heat  # J/kg·K
        delta_t = mat_props.vaporization_temperature - self.ROOM_TEMPERATURE  # K

        # Latent heat of vaporization (estimated)
        latent_heat = specific_heat * 2.5  # J/kg (rough estimate)

        # Volume rate calculation (simplified)
        kerf_width = laser_props.beam_diameter * 1.2  # mm
        kerf_area = kerf_width * thickness  # mm²

        # Power required per unit length
        power_per_mm = (
            density * 1e-9 *  # Convert to kg/mm³
            kerf_area *
            (specific_heat * delta_t + latent_heat)
        )

        # Account for laser efficiency and absorption
        absorption = mat_props.absorption_coefficient
        efficiency = 0.7  # Typical laser efficiency

        required_power = power_per_mm / (absorption * efficiency)

        # Calculate power percentage
        power_percent = min(100, (required_power / laser_props.max_power) * 100)

        # Calculate speed based on thermal diffusion
        thermal_diffusivity = (
            mat_props.thermal_conductivity /
            (density * specific_heat * 1e-6)  # mm²/s
        )

        # Speed limited by thermal diffusion
        max_speed = thermal_diffusivity * 60 / thickness  # mm/min

        # Adjust speed based on power
        speed_factor = min(1.0, power_percent / 70)  # Reduce speed if low power
        speed_mm_min = max_speed * speed_factor

        return power_percent, speed_mm_min, kerf_width

    def _calculate_engraving_from_physics(
        self,
        mat_props: MaterialProperties,
        laser_props: LaserBeamProperties,
        target_depth: float
    ) -> Tuple[float, float, float]:
        """Calculate engraving parameters using physics-based models."""

        # Power calculation for controlled depth removal
        density = mat_props.density  # kg/m³
        specific_heat = mat_props.specific_heat  # J/kg·K
        delta_t = mat_props.melting_point - self.ROOM_TEMPERATURE  # K

        # Volume of material to remove per unit area
        volume_per_area = target_depth  # mm³/mm²

        # Energy required per unit area
        energy_per_area = (
            density * 1e-9 *  # Convert to kg/mm³
            volume_per_area *
            specific_heat * delta_t
        )

        # Account for absorption and efficiency
        absorption = mat_props.absorption_coefficient
        efficiency = 0.8  # Higher efficiency for engraving

        power_density = energy_per_area / (absorption * efficiency)

        # Calculate power percentage
        beam_area = math.pi * (laser_props.beam_diameter / 2) ** 2  # mm²
        required_power = power_density * beam_area
        power_percent = min(100, (required_power / laser_props.max_power) * 100)

        # Calculate speed for controlled heat input
        thermal_diffusivity = (
            mat_props.thermal_conductivity /
            (density * specific_heat * 1e-6)  # mm²/s
        )

        # Speed for controlled heating
        optimal_speed = thermal_diffusivity * 60 / target_depth  # mm/min

        # Line spacing based on beam diameter and desired overlap
        line_spacing = laser_props.beam_diameter * 0.8  # 20% overlap

        return power_percent, optimal_speed, line_spacing

    def _interpolate_cutting_parameters(
        self,
        parameters: List[CuttingParameter],
        thickness: float
    ) -> Tuple[float, float, float]:
        """Interpolate cutting parameters based on thickness."""

        if len(parameters) == 1:
            param = parameters[0]
            return param.power_percent, param.speed_mm_min, param.kerf_width

        # Find bounding parameters
        lower = None
        upper = None

        for param in parameters:
            if param.thickness_min <= thickness <= param.thickness_max:
                # Direct match
                return param.power_percent, param.speed_mm_min, param.kerf_width
            elif param.thickness_max < thickness:
                if not lower or param.thickness_max > lower.thickness_max:
                    lower = param
            elif param.thickness_min > thickness:
                if not upper or param.thickness_min < upper.thickness_min:
                    upper = param

        if lower and upper:
            # Linear interpolation
            t_range = upper.thickness_min - lower.thickness_max
            t_factor = (thickness - lower.thickness_max) / t_range

            power = lower.power_percent + t_factor * (upper.power_percent - lower.power_percent)
            speed = lower.speed_mm_min + t_factor * (upper.speed_mm_min - lower.speed_mm_min)
            kerf = lower.kerf_width + t_factor * (upper.kerf_width - lower.kerf_width)

            return power, speed, kerf
        elif lower:
            # Extrapolate from lower bound
            return lower.power_percent * 1.1, lower.speed_mm_min * 0.9, lower.kerf_width
        elif upper:
            # Extrapolate from upper bound
            return upper.power_percent * 0.9, upper.speed_mm_min * 1.1, upper.kerf_width
        else:
            # Fallback
            return 50.0, 500.0, 0.2

    def _interpolate_engraving_parameters(
        self,
        parameters: List[EngravingParameter],
        target_depth: float
    ) -> Tuple[float, float, float]:
        """Interpolate engraving parameters based on target depth."""

        if len(parameters) == 1:
            param = parameters[0]
            return param.power_percent, param.speed_mm_min, param.line_spacing

        # Find closest parameters by depth
        sorted_params = sorted(parameters, key=lambda p: abs(p.depth_target - target_depth))
        closest = sorted_params[0]

        if len(sorted_params) > 1:
            second_closest = sorted_params[1]

            # Linear interpolation between two closest
            depth_range = abs(second_closest.depth_target - closest.depth_target)
            if depth_range > 0:
                depth_factor = abs(target_depth - closest.depth_target) / depth_range

                power = closest.power_percent + depth_factor * (
                    second_closest.power_percent - closest.power_percent
                )
                speed = closest.speed_mm_min + depth_factor * (
                    second_closest.speed_mm_min - closest.speed_mm_min
                )
                line_spacing = closest.line_spacing + depth_factor * (
                    second_closest.line_spacing - closest.line_spacing
                )

                return power, speed, line_spacing

        return closest.power_percent, closest.speed_mm_min, closest.line_spacing

    def _optimize_cutting_parameters(
        self,
        base_power: float,
        base_speed: float,
        quality_priority: OptimizationTarget,
        thickness: float
    ) -> Tuple[float, float, int]:
        """Optimize cutting parameters based on priority."""

        if quality_priority == OptimizationTarget.SPEED:
            # Increase power, increase speed
            power = min(100, base_power * 1.2)
            speed = base_speed * 1.3
            passes = 1
        elif quality_priority == OptimizationTarget.QUALITY:
            # Reduce power, reduce speed for better control
            power = base_power * 0.8
            speed = base_speed * 0.7
            passes = 1 if thickness < 5 else 2
        else:  # BALANCED
            power = base_power
            speed = base_speed
            passes = 1 if thickness < 8 else 2

        return power, speed, passes

    def _optimize_engraving_parameters(
        self,
        base_power: float,
        base_speed: float,
        quality_priority: OptimizationTarget,
        target_depth: float
    ) -> Tuple[float, float, int]:
        """Optimize engraving parameters based on priority."""

        if quality_priority == OptimizationTarget.SPEED:
            # Higher power, faster speed
            power = min(100, base_power * 1.3)
            speed = base_speed * 1.5
            passes = 1
        elif quality_priority == OptimizationTarget.QUALITY:
            # Lower power, slower speed, multiple passes
            power = base_power * 0.7
            speed = base_speed * 0.6
            passes = max(1, int(target_depth / 0.1))  # 0.1mm per pass
        else:  # BALANCED
            power = base_power
            speed = base_speed
            passes = max(1, int(target_depth / 0.2))  # 0.2mm per pass

        return power, speed, passes

    def _calculate_kerf_compensation(
        self,
        kerf_width: float,
        material_category: str
    ) -> float:
        """Calculate kerf compensation based on material and kerf width."""

        # Material-specific compensation factors
        compensation_factors = {
            "wood": 0.5,      # Wood burns predictably
            "acrylic": 0.6,   # Acrylic melts slightly
            "metal": 0.4,     # Metal has minimal thermal effects
            "fabric": 0.7,    # Fabric can shrink/burn
            "cardboard": 0.6, # Similar to wood but less dense
        }

        factor = compensation_factors.get(material_category, 0.5)
        return kerf_width * factor

    def _calculate_overlap_percentage(
        self,
        line_spacing: float,
        beam_diameter: float,
        quality_priority: OptimizationTarget
    ) -> float:
        """Calculate optimal overlap percentage for engraving."""

        if quality_priority == OptimizationTarget.SPEED:
            overlap = 10  # Minimal overlap for speed
        elif quality_priority == OptimizationTarget.QUALITY:
            overlap = 30  # High overlap for smooth finish
        else:  # BALANCED
            overlap = 20  # Moderate overlap

        # Adjust based on line spacing vs beam diameter
        spacing_ratio = line_spacing / beam_diameter
        if spacing_ratio > 1.0:
            overlap = max(5, overlap - 10)  # Reduce overlap if spacing is large

        return overlap

    def _estimate_cutting_time(
        self,
        perimeter: float,
        speed: float,
        passes: int
    ) -> float:
        """Estimate cutting time in minutes."""

        # Basic time calculation
        cutting_time = (perimeter * passes) / speed

        # Add overhead for acceleration/deceleration
        overhead_factor = 1.2

        return cutting_time * overhead_factor

    def _estimate_engraving_time(
        self,
        area: float,
        speed: float,
        line_spacing: float,
        passes: int
    ) -> float:
        """Estimate engraving time in minutes."""

        # Calculate total path length
        width = math.sqrt(area)  # Assuming square area
        lines = width / line_spacing
        path_length = lines * width * passes

        # Basic time calculation
        engraving_time = path_length / speed

        # Add overhead for direction changes
        overhead_factor = 1.3

        return engraving_time * overhead_factor

    def _predict_cutting_quality(
        self,
        power: float,
        speed: float,
        thickness: float,
        mat_props: MaterialProperties,
        quality_priority: OptimizationTarget
    ) -> float:
        """Predict cutting quality score (0-10)."""

        # Power-to-thickness ratio
        power_ratio = power / (thickness * 10)  # Normalize
        optimal_power_ratio = 0.8
        power_score = 10 * (1 - abs(power_ratio - optimal_power_ratio))

        # Speed score based on thermal properties
        thermal_score = min(10, mat_props.thermal_conductivity / 50)

        # Material absorption score
        absorption_score = mat_props.absorption_coefficient * 10

        # Priority adjustment
        if quality_priority == OptimizationTarget.QUALITY:
            quality_boost = 1.5
        elif quality_priority == OptimizationTarget.SPEED:
            quality_boost = 0.8
        else:
            quality_boost = 1.0

        base_score = (power_score + thermal_score + absorption_score) / 3
        return min(10, max(0, base_score * quality_boost))

    def _predict_engraving_quality(
        self,
        power: float,
        speed: float,
        line_spacing: float,
        target_depth: float,
        mat_props: MaterialProperties,
        quality_priority: OptimizationTarget
    ) -> float:
        """Predict engraving quality score (0-10)."""

        # Power control score
        power_control = 10 - (power / 10)  # Lower power = better control

        # Speed consistency score
        speed_score = min(10, 2000 / speed)  # Slower = more consistent

        # Line spacing score
        spacing_score = 10 / (1 + line_spacing)  # Closer lines = better

        # Depth precision score
        depth_score = min(10, 1 / target_depth)  # Shallow = more precise

        # Priority adjustment
        if quality_priority == OptimizationTarget.QUALITY:
            quality_boost = 1.3
        elif quality_priority == OptimizationTarget.SPEED:
            quality_boost = 0.7
        else:
            quality_boost = 1.0

        base_score = (power_control + speed_score + spacing_score + depth_score) / 4
        return min(10, max(0, base_score * quality_boost))

    def _generate_cutting_advice(
        self,
        power: float,
        speed: float,
        thickness: float,
        material: Material,
        quality_score: float
    ) -> Tuple[List[str], List[str]]:
        """Generate warnings and recommendations for cutting."""

        warnings = []
        recommendations = []

        # High power warnings
        if power > 80:
            warnings.append("High power setting may cause excessive burning")
            recommendations.append("Consider reducing power and using multiple passes")

        # Thick material warnings
        if thickness > 10:
            warnings.append("Thick material may require multiple passes")
            recommendations.append("Use air assist and allow cooling between passes")

        # Material-specific advice
        if material.toxic_fumes:
            warnings.append("Material produces toxic fumes - ensure proper ventilation")

        if material.fire_risk == "high":
            warnings.append("High fire risk material - monitor closely during cutting")

        # Quality-based recommendations
        if quality_score < 6:
            recommendations.append("Consider test cuts to optimize parameters")
            recommendations.append("Check material surface and laser focus")

        return warnings, recommendations

    def _generate_engraving_advice(
        self,
        power: float,
        speed: float,
        target_depth: float,
        thickness: float,
        material: Material,
        quality_score: float
    ) -> Tuple[List[str], List[str]]:
        """Generate warnings and recommendations for engraving."""

        warnings = []
        recommendations = []

        # Deep engraving warnings
        if target_depth > thickness * 0.5:
            warnings.append("Deep engraving may compromise material integrity")

        # Speed warnings
        if speed > 1500:
            warnings.append("High speed may reduce engraving consistency")
            recommendations.append("Consider reducing speed for better quality")

        # Material-specific advice
        if material.category == "acrylic":
            recommendations.append("Use masking tape to prevent surface marking")

        if material.category == "wood":
            recommendations.append("Consider grain direction for optimal results")

        # Quality improvements
        if quality_score < 7:
            recommendations.append("Use test patterns to verify depth and quality")
            recommendations.append("Ensure consistent material thickness")

        return warnings, recommendations

    def _extract_material_properties(self, material: Material) -> MaterialProperties:
        """Extract and validate material properties from database model."""

        # Use provided values or defaults based on material category
        defaults = self._get_material_defaults(material.category)

        return MaterialProperties(
            density=material.density or defaults["density"],
            melting_point=material.melting_point or defaults["melting_point"],
            thermal_conductivity=material.thermal_conductivity or defaults["thermal_conductivity"],
            specific_heat=material.specific_heat or defaults["specific_heat"],
            absorption_coefficient=material.absorption_coefficient or defaults["absorption_coefficient"],
            reflectivity=material.reflectivity or defaults["reflectivity"],
            vaporization_temperature=material.vaporization_temperature or defaults["vaporization_temperature"]
        )

    def _get_material_defaults(self, category: str) -> Dict[str, float]:
        """Get default material properties by category."""

        defaults = {
            "wood": {
                "density": 600,  # kg/m³
                "melting_point": 250,  # °C
                "thermal_conductivity": 0.15,  # W/m·K
                "specific_heat": 1600,  # J/kg·K
                "absorption_coefficient": 0.85,
                "reflectivity": 0.10,
                "vaporization_temperature": 400
            },
            "acrylic": {
                "density": 1180,
                "melting_point": 160,
                "thermal_conductivity": 0.19,
                "specific_heat": 1460,
                "absorption_coefficient": 0.95,
                "reflectivity": 0.04,
                "vaporization_temperature": 350
            },
            "metal": {
                "density": 2700,  # Aluminum
                "melting_point": 660,
                "thermal_conductivity": 237,
                "specific_heat": 900,
                "absorption_coefficient": 0.15,
                "reflectivity": 0.80,
                "vaporization_temperature": 2470
            },
            "cardboard": {
                "density": 200,
                "melting_point": 200,
                "thermal_conductivity": 0.06,
                "specific_heat": 1340,
                "absorption_coefficient": 0.90,
                "reflectivity": 0.05,
                "vaporization_temperature": 350
            }
        }

        return defaults.get(category, defaults["wood"])  # Default to wood

    async def _get_material(self, material_id: int) -> Optional[Material]:
        """Get material by ID."""
        stmt = select(Material).where(Material.id == material_id)
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def _get_laser_machine(self, machine_id: int) -> Optional[LaserMachine]:
        """Get laser machine by ID."""
        stmt = select(LaserMachine).where(LaserMachine.id == machine_id)
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def _get_cutting_parameters(
        self,
        material_id: int,
        thickness: float
    ) -> List[CuttingParameter]:
        """Get cutting parameters for material and thickness range."""
        stmt = select(CuttingParameter).where(
            and_(
                CuttingParameter.material_id == material_id,
                or_(
                    and_(
                        CuttingParameter.thickness_min <= thickness,
                        CuttingParameter.thickness_max >= thickness
                    ),
                    CuttingParameter.thickness_min <= thickness + 2,  # Include nearby ranges
                    CuttingParameter.thickness_max >= thickness - 2
                )
            )
        ).order_by(
            func.abs(CuttingParameter.thickness_min - thickness)
        ).limit(3)

        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def _get_engraving_parameters(
        self,
        material_id: int,
        target_depth: float
    ) -> List[EngravingParameter]:
        """Get engraving parameters for material and target depth."""
        stmt = select(EngravingParameter).where(
            EngravingParameter.material_id == material_id
        ).order_by(
            func.abs(EngravingParameter.depth_target - target_depth)
        ).limit(3)

        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def calculate_multi_pass_strategy(
        self,
        material_id: int,
        thickness: float,
        max_single_pass: float = 6.0
    ) -> Dict[str, Any]:
        """
        Calculate optimal multi-pass cutting strategy for thick materials.

        Args:
            material_id: Material ID
            thickness: Total material thickness
            max_single_pass: Maximum recommended single-pass thickness

        Returns:
            Dictionary with multi-pass strategy details
        """
        if thickness <= max_single_pass:
            return {
                "passes": 1,
                "pass_depths": [thickness],
                "total_time_multiplier": 1.0,
                "cooling_time": 0,
                "strategy": "single_pass"
            }

        # Calculate number of passes needed
        passes = math.ceil(thickness / max_single_pass)
        pass_depth = thickness / passes

        # Calculate cooling time between passes (material dependent)
        material = await self._get_material(material_id)
        if material:
            mat_props = self._extract_material_properties(material)
            cooling_time = self._calculate_cooling_time(
                pass_depth, mat_props.thermal_conductivity
            )
        else:
            cooling_time = 30  # Default 30 seconds

        return {
            "passes": passes,
            "pass_depths": [pass_depth] * passes,
            "total_time_multiplier": passes + (passes - 1) * (cooling_time / 60),
            "cooling_time": cooling_time,
            "strategy": "multi_pass",
            "recommendations": [
                f"Cut {passes} passes of {pass_depth:.1f}mm each",
                f"Allow {cooling_time}s cooling between passes",
                "Use air assist throughout cutting process"
            ]
        }

    def _calculate_cooling_time(
        self,
        pass_depth: float,
        thermal_conductivity: float
    ) -> float:
        """Calculate cooling time between passes."""
        # Simplified cooling time calculation
        # Based on thermal diffusion and material thickness
        base_time = 20  # seconds
        depth_factor = pass_depth / 3.0  # Normalize to 3mm
        conductivity_factor = 50 / thermal_conductivity  # Normalize

        return base_time * depth_factor * conductivity_factor

    async def optimize_cutting_sequence(
        self,
        cut_paths: List[Dict[str, Any]],
        material_id: int
    ) -> List[Dict[str, Any]]:
        """
        Optimize cutting sequence for heat management and quality.

        Args:
            cut_paths: List of cutting paths with coordinates and properties
            material_id: Material ID for thermal properties

        Returns:
            Optimized sequence of cutting paths
        """
        # Get material thermal properties
        material = await self._get_material(material_id)
        if not material:
            return cut_paths  # Return original if material not found

        mat_props = self._extract_material_properties(material)

        # Calculate thermal diffusion distance
        thermal_diffusion = math.sqrt(mat_props.thermal_conductivity * 10)  # Simplified

        # Sort paths by heat management strategy
        optimized_paths = []
        remaining_paths = cut_paths.copy()

        while remaining_paths:
            if not optimized_paths:
                # Start with any path
                next_path = remaining_paths.pop(0)
            else:
                # Find path that's far enough from last cut
                last_path = optimized_paths[-1]
                best_path = None
                max_distance = 0

                for path in remaining_paths:
                    distance = self._calculate_path_distance(last_path, path)
                    if distance > max_distance:
                        max_distance = distance
                        best_path = path

                # If all paths are too close, add cooling delay
                if max_distance < thermal_diffusion:
                    optimized_paths[-1]["cooling_delay"] = 10  # seconds

                next_path = best_path or remaining_paths.pop(0)
                remaining_paths.remove(next_path)

            optimized_paths.append(next_path)

        return optimized_paths

    def _calculate_path_distance(
        self,
        path1: Dict[str, Any],
        path2: Dict[str, Any]
    ) -> float:
        """Calculate distance between two cutting paths."""
        # Simplified distance calculation using path centers
        x1 = path1.get("center_x", 0)
        y1 = path1.get("center_y", 0)
        x2 = path2.get("center_x", 0)
        y2 = path2.get("center_y", 0)

        return math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)

    async def estimate_material_cost(
        self,
        material_id: int,
        area_used: float,  # mm²
        waste_factor: float = 1.2
    ) -> Optional[float]:
        """
        Estimate material cost for a cutting job.

        Args:
            material_id: Material ID
            area_used: Area of material used in mm²
            waste_factor: Factor accounting for waste and kerf

        Returns:
            Estimated cost or None if cost data unavailable
        """
        material = await self._get_material(material_id)
        if not material or not material.cost_per_unit:
            return None

        # Assume cost_per_unit is per standard sheet (e.g., 600x400mm)
        standard_sheet_area = 600 * 400  # mm²

        # Calculate actual area needed including waste
        actual_area = area_used * waste_factor

        # Calculate cost
        sheets_needed = actual_area / standard_sheet_area
        cost = sheets_needed * material.cost_per_unit

        return round(cost, 2)