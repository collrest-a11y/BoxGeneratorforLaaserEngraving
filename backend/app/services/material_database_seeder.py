"""
Material database seeder with comprehensive material properties and parameters.
"""
from typing import List, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from ..models.material import Material, CuttingParameter, EngravingParameter
from ..schemas.material import MaterialCategory, EdgeQuality, SurfaceFinish, OptimizationTarget


class MaterialDatabaseSeeder:
    """Seed the database with comprehensive material data."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def seed_all_materials(self) -> None:
        """Seed database with all material categories."""
        await self.seed_wood_materials()
        await self.seed_acrylic_materials()
        await self.seed_metal_materials()
        await self.seed_fabric_materials()
        await self.seed_paper_materials()
        await self.seed_composite_materials()
        await self.db.commit()

    async def seed_wood_materials(self) -> None:
        """Seed wood materials with cutting and engraving parameters."""

        # Plywood - Baltic Birch
        plywood = Material(
            name="Baltic Birch Plywood",
            category=MaterialCategory.WOOD,
            description="High-quality multi-layer plywood ideal for precision cutting",
            density=650,  # kg/m³
            melting_point=250,
            thermal_conductivity=0.15,
            specific_heat=1600,
            absorption_coefficient=0.85,
            reflectivity=0.10,
            vaporization_temperature=400,
            thickness_min=3.0,
            thickness_max=25.0,
            color="Light brown",
            toxic_fumes=False,
            requires_ventilation=True,
            fire_risk="medium"
        )
        self.db.add(plywood)
        await self.db.flush()

        # Plywood cutting parameters
        await self._add_cutting_parameters(plywood.id, [
            (3.0, 5.0, 45, 800, 1, 0.15),
            (6.0, 9.0, 55, 600, 1, 0.18),
            (12.0, 15.0, 70, 400, 2, 0.22),
            (18.0, 25.0, 85, 250, 3, 0.25)
        ])

        # Plywood engraving parameters
        await self._add_engraving_parameters(plywood.id, [
            (0.1, 25, 1200, 1, 0.1, 15),
            (0.3, 35, 800, 1, 0.12, 20),
            (0.5, 45, 600, 2, 0.15, 25),
            (1.0, 60, 400, 3, 0.18, 30)
        ])

        # MDF
        mdf = Material(
            name="Medium Density Fiberboard (MDF)",
            category=MaterialCategory.WOOD,
            description="Smooth, dense engineered wood product",
            density=720,
            melting_point=240,
            thermal_conductivity=0.13,
            specific_heat=1550,
            absorption_coefficient=0.88,
            reflectivity=0.08,
            vaporization_temperature=380,
            thickness_min=3.0,
            thickness_max=20.0,
            color="Light tan",
            toxic_fumes=True,  # Contains formaldehyde
            requires_ventilation=True,
            fire_risk="medium"
        )
        self.db.add(mdf)
        await self.db.flush()

        await self._add_cutting_parameters(mdf.id, [
            (3.0, 6.0, 50, 700, 1, 0.18),
            (9.0, 12.0, 65, 450, 2, 0.22),
            (15.0, 20.0, 80, 300, 3, 0.26)
        ])

        # Hardwood - Oak
        oak = Material(
            name="Red Oak",
            category=MaterialCategory.WOOD,
            description="Dense hardwood with prominent grain pattern",
            density=750,
            melting_point=280,
            thermal_conductivity=0.17,
            specific_heat=1700,
            absorption_coefficient=0.82,
            reflectivity=0.12,
            vaporization_temperature=420,
            thickness_min=3.0,
            thickness_max=15.0,
            color="Reddish brown",
            toxic_fumes=False,
            requires_ventilation=True,
            fire_risk="medium"
        )
        self.db.add(oak)
        await self.db.flush()

        await self._add_cutting_parameters(oak.id, [
            (3.0, 6.0, 60, 500, 1, 0.16),
            (9.0, 12.0, 75, 350, 2, 0.20),
            (12.0, 15.0, 90, 250, 3, 0.24)
        ])

    async def seed_acrylic_materials(self) -> None:
        """Seed acrylic materials with parameters."""

        # Cast Acrylic
        cast_acrylic = Material(
            name="Cast Acrylic (PMMA)",
            category=MaterialCategory.ACRYLIC,
            description="High-quality cast acrylic with excellent optical clarity",
            density=1180,
            melting_point=160,
            thermal_conductivity=0.19,
            specific_heat=1460,
            absorption_coefficient=0.95,
            reflectivity=0.04,
            vaporization_temperature=350,
            thickness_min=1.0,
            thickness_max=20.0,
            color="Clear",
            toxic_fumes=True,  # Produces acrylic acid vapors
            requires_ventilation=True,
            fire_risk="low"
        )
        self.db.add(cast_acrylic)
        await self.db.flush()

        await self._add_cutting_parameters(cast_acrylic.id, [
            (1.0, 3.0, 15, 1000, 1, 0.12),
            (4.0, 6.0, 25, 800, 1, 0.15),
            (8.0, 12.0, 40, 500, 1, 0.18),
            (15.0, 20.0, 60, 300, 2, 0.22)
        ])

        await self._add_engraving_parameters(cast_acrylic.id, [
            (0.05, 15, 1500, 1, 0.08, 10),
            (0.1, 20, 1200, 1, 0.10, 15),
            (0.2, 30, 800, 1, 0.12, 20),
            (0.5, 45, 500, 2, 0.15, 25)
        ])

        # Extruded Acrylic
        extruded_acrylic = Material(
            name="Extruded Acrylic",
            category=MaterialCategory.ACRYLIC,
            description="More affordable extruded acrylic, slightly lower quality than cast",
            density=1190,
            melting_point=155,
            thermal_conductivity=0.18,
            specific_heat=1420,
            absorption_coefficient=0.92,
            reflectivity=0.06,
            vaporization_temperature=340,
            thickness_min=1.0,
            thickness_max=15.0,
            color="Clear",
            toxic_fumes=True,
            requires_ventilation=True,
            fire_risk="low"
        )
        self.db.add(extruded_acrylic)
        await self.db.flush()

        await self._add_cutting_parameters(extruded_acrylic.id, [
            (1.0, 3.0, 18, 900, 1, 0.14),
            (4.0, 6.0, 28, 700, 1, 0.17),
            (8.0, 12.0, 45, 450, 1, 0.20),
            (12.0, 15.0, 65, 280, 2, 0.24)
        ])

    async def seed_metal_materials(self) -> None:
        """Seed metal materials with parameters."""

        # Aluminum
        aluminum = Material(
            name="Aluminum 6061-T6",
            category=MaterialCategory.METAL,
            description="General purpose aluminum alloy, good for laser cutting",
            density=2700,
            melting_point=660,
            thermal_conductivity=237,
            specific_heat=900,
            absorption_coefficient=0.15,  # Low absorption for CO2 laser
            reflectivity=0.80,
            vaporization_temperature=2470,
            thickness_min=0.5,
            thickness_max=3.0,  # Limited by laser power
            color="Silver",
            toxic_fumes=False,
            requires_ventilation=True,
            fire_risk="low"
        )
        self.db.add(aluminum)
        await self.db.flush()

        await self._add_cutting_parameters(aluminum.id, [
            (0.5, 1.0, 95, 200, 1, 0.10),
            (1.5, 2.0, 100, 150, 2, 0.12),
            (2.5, 3.0, 100, 100, 3, 0.15)
        ])

        # Stainless Steel
        stainless_steel = Material(
            name="Stainless Steel 304",
            category=MaterialCategory.METAL,
            description="Corrosion-resistant steel, challenging to laser cut",
            density=8000,
            melting_point=1400,
            thermal_conductivity=16,
            specific_heat=500,
            absorption_coefficient=0.25,
            reflectivity=0.70,
            vaporization_temperature=2870,
            thickness_min=0.5,
            thickness_max=2.0,
            color="Silver",
            toxic_fumes=False,
            requires_ventilation=True,
            fire_risk="low"
        )
        self.db.add(stainless_steel)
        await self.db.flush()

        await self._add_cutting_parameters(stainless_steel.id, [
            (0.5, 1.0, 100, 150, 2, 0.12),
            (1.5, 2.0, 100, 80, 3, 0.15)
        ])

    async def seed_fabric_materials(self) -> None:
        """Seed fabric materials with parameters."""

        # Cotton
        cotton = Material(
            name="Cotton Fabric",
            category=MaterialCategory.FABRIC,
            description="Natural cotton fabric, various weights",
            density=80,  # kg/m³ (very light)
            melting_point=210,
            thermal_conductivity=0.04,
            specific_heat=1300,
            absorption_coefficient=0.92,
            reflectivity=0.05,
            vaporization_temperature=300,
            thickness_min=0.1,
            thickness_max=2.0,
            color="Various",
            toxic_fumes=False,
            requires_ventilation=True,
            fire_risk="high"
        )
        self.db.add(cotton)
        await self.db.flush()

        await self._add_cutting_parameters(cotton.id, [
            (0.1, 0.5, 15, 2000, 1, 0.05),
            (0.5, 1.0, 25, 1500, 1, 0.08),
            (1.0, 2.0, 35, 1000, 1, 0.10)
        ])

        # Felt
        felt = Material(
            name="Wool Felt",
            category=MaterialCategory.FABRIC,
            description="Dense wool felt, excellent for laser cutting",
            density=150,
            melting_point=230,
            thermal_conductivity=0.05,
            specific_heat=1400,
            absorption_coefficient=0.95,
            reflectivity=0.03,
            vaporization_temperature=320,
            thickness_min=1.0,
            thickness_max=5.0,
            color="Various",
            toxic_fumes=False,
            requires_ventilation=True,
            fire_risk="medium"
        )
        self.db.add(felt)
        await self.db.flush()

        await self._add_cutting_parameters(felt.id, [
            (1.0, 2.0, 20, 1200, 1, 0.08),
            (3.0, 4.0, 30, 800, 1, 0.12),
            (4.0, 5.0, 40, 600, 1, 0.15)
        ])

    async def seed_paper_materials(self) -> None:
        """Seed paper and cardboard materials."""

        # Cardboard
        cardboard = Material(
            name="Corrugated Cardboard",
            category=MaterialCategory.CARDBOARD,
            description="Standard corrugated cardboard for packaging",
            density=200,
            melting_point=200,
            thermal_conductivity=0.06,
            specific_heat=1340,
            absorption_coefficient=0.90,
            reflectivity=0.05,
            vaporization_temperature=350,
            thickness_min=3.0,
            thickness_max=10.0,
            color="Brown",
            toxic_fumes=False,
            requires_ventilation=True,
            fire_risk="high"
        )
        self.db.add(cardboard)
        await self.db.flush()

        await self._add_cutting_parameters(cardboard.id, [
            (3.0, 5.0, 25, 1500, 1, 0.10),
            (6.0, 8.0, 35, 1000, 1, 0.15),
            (8.0, 10.0, 45, 800, 1, 0.18)
        ])

        # Paper
        paper = Material(
            name="Heavy Paper/Cardstock",
            category=MaterialCategory.PAPER,
            description="Heavy paper and cardstock for detailed cutting",
            density=300,
            melting_point=180,
            thermal_conductivity=0.05,
            specific_heat=1200,
            absorption_coefficient=0.88,
            reflectivity=0.08,
            vaporization_temperature=280,
            thickness_min=0.2,
            thickness_max=1.0,
            color="Various",
            toxic_fumes=False,
            requires_ventilation=True,
            fire_risk="high"
        )
        self.db.add(paper)
        await self.db.flush()

        await self._add_cutting_parameters(paper.id, [
            (0.2, 0.4, 8, 3000, 1, 0.03),
            (0.5, 0.8, 12, 2500, 1, 0.05),
            (0.8, 1.0, 18, 2000, 1, 0.06)
        ])

    async def seed_composite_materials(self) -> None:
        """Seed composite and specialty materials."""

        # Leather
        leather = Material(
            name="Vegetable Tanned Leather",
            category=MaterialCategory.LEATHER,
            description="Natural vegetable tanned leather",
            density=850,
            melting_point=200,
            thermal_conductivity=0.14,
            specific_heat=1500,
            absorption_coefficient=0.85,
            reflectivity=0.10,
            vaporization_temperature=320,
            thickness_min=1.0,
            thickness_max=8.0,
            color="Brown",
            toxic_fumes=False,
            requires_ventilation=True,
            fire_risk="medium"
        )
        self.db.add(leather)
        await self.db.flush()

        await self._add_cutting_parameters(leather.id, [
            (1.0, 2.0, 30, 800, 1, 0.12),
            (3.0, 5.0, 45, 500, 1, 0.18),
            (6.0, 8.0, 60, 350, 2, 0.22)
        ])

        # Rubber
        rubber = Material(
            name="Natural Rubber Sheet",
            category=MaterialCategory.RUBBER,
            description="Natural rubber sheeting",
            density=920,
            melting_point=180,
            thermal_conductivity=0.16,
            specific_heat=2000,
            absorption_coefficient=0.88,
            reflectivity=0.08,
            vaporization_temperature=300,
            thickness_min=1.0,
            thickness_max=10.0,
            color="Black",
            toxic_fumes=True,
            requires_ventilation=True,
            fire_risk="medium"
        )
        self.db.add(rubber)
        await self.db.flush()

        await self._add_cutting_parameters(rubber.id, [
            (1.0, 3.0, 25, 600, 1, 0.15),
            (4.0, 6.0, 40, 400, 1, 0.20),
            (7.0, 10.0, 55, 250, 2, 0.25)
        ])

        # Foam
        foam = Material(
            name="EVA Foam",
            category=MaterialCategory.FOAM,
            description="Ethylene-vinyl acetate foam for crafting",
            density=50,
            melting_point=85,
            thermal_conductivity=0.03,
            specific_heat=2100,
            absorption_coefficient=0.95,
            reflectivity=0.02,
            vaporization_temperature=200,
            thickness_min=1.0,
            thickness_max=15.0,
            color="Various",
            toxic_fumes=True,
            requires_ventilation=True,
            fire_risk="medium"
        )
        self.db.add(foam)
        await self.db.flush()

        await self._add_cutting_parameters(foam.id, [
            (1.0, 3.0, 15, 1200, 1, 0.10),
            (4.0, 8.0, 25, 800, 1, 0.15),
            (10.0, 15.0, 35, 500, 1, 0.20)
        ])

    async def _add_cutting_parameters(
        self,
        material_id: int,
        params: List[tuple]
    ) -> None:
        """Add cutting parameters for a material."""

        for thickness_min, thickness_max, power, speed, passes, kerf in params:
            cutting_param = CuttingParameter(
                material_id=material_id,
                thickness_min=thickness_min,
                thickness_max=thickness_max,
                power_percent=power,
                speed_mm_min=speed,
                passes=passes,
                air_assist=True,
                kerf_width=kerf,
                kerf_compensation=kerf * 0.5,
                edge_quality=EdgeQuality.GOOD,
                cut_speed_rating=7,
                optimized_for=OptimizationTarget.BALANCED
            )
            self.db.add(cutting_param)

    async def _add_engraving_parameters(
        self,
        material_id: int,
        params: List[tuple]
    ) -> None:
        """Add engraving parameters for a material."""

        for depth, power, speed, passes, line_spacing, overlap in params:
            engraving_param = EngravingParameter(
                material_id=material_id,
                depth_target=depth,
                depth_tolerance=0.05,
                power_percent=power,
                speed_mm_min=speed,
                passes=passes,
                line_spacing=line_spacing,
                overlap_percent=overlap,
                surface_finish=SurfaceFinish.SMOOTH,
                contrast_level="medium",
                raster_angle=0.0,
                bidirectional=True
            )
            self.db.add(engraving_param)

    async def get_material_count(self) -> Dict[str, int]:
        """Get count of materials by category."""
        from sqlalchemy import func, select

        stmt = select(
            Material.category,
            func.count(Material.id).label('count')
        ).group_by(Material.category)

        result = await self.db.execute(stmt)
        return {row.category: row.count for row in result}

    async def verify_seeded_data(self) -> Dict[str, Any]:
        """Verify that data was seeded correctly."""
        from sqlalchemy import func, select

        # Count materials
        material_count = await self.db.scalar(select(func.count(Material.id)))

        # Count cutting parameters
        cutting_param_count = await self.db.scalar(select(func.count(CuttingParameter.id)))

        # Count engraving parameters
        engraving_param_count = await self.db.scalar(select(func.count(EngravingParameter.id)))

        # Count by category
        material_by_category = await self.get_material_count()

        return {
            "total_materials": material_count,
            "cutting_parameters": cutting_param_count,
            "engraving_parameters": engraving_param_count,
            "materials_by_category": material_by_category,
            "seeded_successfully": material_count > 0
        }


async def seed_material_database(db: AsyncSession) -> Dict[str, Any]:
    """Convenience function to seed the material database."""
    seeder = MaterialDatabaseSeeder(db)
    await seeder.seed_all_materials()
    return await seeder.verify_seeded_data()