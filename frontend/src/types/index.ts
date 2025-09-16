// User types
export interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'user';
  createdAt: string;
  updatedAt: string;
}

// Project types for laser engraving
export interface Project {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  settings: ProjectSettings;
  files: ProjectFile[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSettings {
  material: Material;
  dimensions: Dimensions;
  laserSettings: LaserSettings;
}

export interface Material {
  type: 'wood' | 'acrylic' | 'leather' | 'metal' | 'other';
  thickness: number; // in mm
  name: string;
}

export interface Dimensions {
  width: number; // in mm
  height: number; // in mm
  depth?: number; // in mm
}

export interface LaserSettings {
  power: number; // percentage
  speed: number; // mm/min
  passes: number;
}

export interface ProjectFile {
  id: string;
  name: string;
  type: 'svg' | 'dxf' | 'png' | 'jpg';
  size: number; // in bytes
  url: string;
  uploadedAt: string;
}

// Form types
export interface FormFieldProps {
  error?: string;
  label?: string;
  required?: boolean;
}

// API types
export interface ApiResponse<T = unknown> {
  data: T;
  message: string;
  success: boolean;
}

export interface ApiError {
  message: string;
  code: string;
  details?: Record<string, unknown>;
}

// Box Designer types
export type UnitType = 'mm' | 'cm' | 'in' | 'ft';

export type JointType = 'finger' | 'dado' | 'rabbet' | 'box' | 'dovetail' | 'mortise' | 'tenon' | 'custom';

// Advanced hinge types
export type HingeType = 'piano' | 'butt' | 'living' | 'invisible' | 'continuous';

export interface HingeConfiguration {
  type: HingeType;
  length: number;
  pinHoleDiameter?: number; // For piano hinges
  leafWidth?: number; // For butt hinges
  flexPattern?: LivingHingePattern; // For living hinges
  mountingHoles?: MountingHole[];
  clearance: number; // Operating clearance
  material?: string; // Hinge material (metal, plastic, etc.)
}

// Living hinge patterns
export type LivingHingePattern = 'straight' | 'curved' | 'honeycomb' | 'wave' | 'custom';

export interface LivingHingeConfig {
  pattern: LivingHingePattern;
  cutWidth: number; // Width of each cut
  spacing: number; // Spacing between cuts
  bendRadius: number; // Target bend radius
  flexibility: number; // 0-1 flexibility rating
  stressAnalysis?: {
    maxStress: number; // MPa
    safetyFactor: number;
    fatigueRating: number; // cycles
  };
}

export interface BoxDimensions {
  length: number;
  width: number;
  height: number;
  unit: UnitType;
}

export interface BoxJointConfig {
  type: JointType;
  fingerWidth?: number; // For finger joints - auto calculated if not specified
  fingerCount?: number; // Alternative to fingerWidth
  margin: number; // Edge margin in same unit as dimensions
  kerf: number; // Laser kerf compensation
}

export interface BoxMaterial extends Material {
  kerfCompensation: number; // Material-specific kerf compensation
  density?: number; // kg/m³ for weight calculations
  color?: string; // For preview rendering
}

export interface BoxTemplate {
  id: string;
  name: string;
  description: string;
  category: 'basic' | 'advanced' | 'decorative' | 'functional';
  thumbnail?: string;
  defaultDimensions: BoxDimensions;
  defaultMaterial: Partial<BoxMaterial>;
  defaultJoints: BoxJointConfig;
  features: string[]; // e.g., ['lid', 'dividers', 'handles']
  complexity: 'beginner' | 'intermediate' | 'advanced';
}

export interface BoxDesign {
  id?: string;
  name: string;
  template?: BoxTemplate;
  dimensions: BoxDimensions;
  material: BoxMaterial;
  joints: BoxJointConfig;
  features: {
    hasLid: boolean;
    hasDividers: boolean;
    dividerConfig?: {
      horizontal: number;
      vertical: number;
    };
    hasHandles: boolean;
    handleType?: 'cut' | 'attached';
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface BoxPanel {
  id: string;
  name: string; // 'front', 'back', 'left', 'right', 'top', 'bottom'
  type: 'side' | 'top' | 'bottom' | 'divider';
  dimensions: {
    width: number;
    height: number;
  };
  cutPath: string; // SVG path data
  scorePath?: string; // Optional score lines
  markPath?: string; // Optional marking lines
}

export interface BoxExportSettings {
  format: 'svg' | 'dxf' | 'pdf';
  dpi: number;
  margins: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  layout: 'single' | 'nested' | 'separated';
  includeScoreLines: boolean;
  includeMarkings: boolean;
  optimizeCutOrder: boolean;
}

// Validation error types
export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

export interface BoxValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

// Laser Calculator types
export interface LaserMaterial extends BoxMaterial {
  id: string;
  category: 'wood' | 'acrylic' | 'metal' | 'fabric' | 'glass' | 'leather' | 'other';
  properties: {
    density: number; // kg/m³
    meltingPoint?: number; // °C
    thermalConductivity: number; // W/mK
    absorptionCoefficient?: number; // for laser wavelength
  };
  cuttingParameters: LaserParameters[];
  engravingParameters: LaserParameters[];
  validated: boolean; // Has been tested and verified
  userAdded: boolean; // Custom material added by user
}

export interface LaserParameters {
  thicknessMin: number; // mm
  thicknessMax: number; // mm
  power: number; // percentage (0-100)
  speed: number; // mm/min
  passes: number;
  kerfWidth: number; // mm
  quality: 'draft' | 'standard' | 'high' | 'precision';
  pulseFrequency?: number; // Hz for pulsed lasers
  airAssist?: boolean;
  notes?: string;
}

export interface LaserCalculationRequest {
  material: LaserMaterial;
  thickness: number; // mm
  operation: 'cut' | 'engrave';
  engraveDepth?: number; // mm for engraving
  quality: LaserParameters['quality'];
  laserSpecs?: {
    maxPower: number; // watts
    wavelength: number; // nm
    beamDiameter: number; // mm
  };
}

export interface LaserCalculationResult {
  parameters: LaserParameters;
  estimatedTime: number; // minutes
  confidence: number; // 0-1, accuracy confidence
  warnings: string[];
  recommendations: string[];
  costEstimate?: {
    materialCost: number;
    timeCost: number;
    energyCost: number;
    total: number;
  };
}

export interface MaterialPreset {
  id: string;
  name: string;
  description?: string;
  material: LaserMaterial;
  defaultThickness: number;
  tags: string[];
  createdBy: string;
  public: boolean;
  usageCount: number;
  rating?: number; // 1-5 stars
  createdAt: string;
  updatedAt: string;
}

export interface LaserCalculatorState {
  selectedMaterial?: LaserMaterial;
  thickness: number;
  operation: 'cut' | 'engrave';
  engraveDepth: number;
  quality: LaserParameters['quality'];
  calculationResult?: LaserCalculationResult;
  isCalculating: boolean;
  searchTerm: string;
  selectedCategory?: LaserMaterial['category'];
  favoritePresets: string[];
}

// Advanced Box Designer Types for Issue #6
export interface MountingHole {
  x: number;
  y: number;
  diameter: number;
  countersink?: number;
}

export interface DividerSystem {
  type: 'grid' | 'custom' | 'removable';
  gridConfig?: {
    rows: number;
    columns: number;
    cellWidth?: number;
    cellHeight?: number;
    pattern: 'rectangular' | 'hexagonal';
  };
  customCompartments?: Compartment[];
  removableInserts?: RemovableInsert[];
  material?: BoxMaterial; // Can be different from main box material
}

export interface Compartment {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  depth?: number;
  label?: string;
}

export interface RemovableInsert {
  id: string;
  compartments: Compartment[];
  tolerance: number; // Press-fit tolerance
  tabDesign?: {
    hasTab: boolean;
    tabWidth: number;
    tabHeight: number;
  };
}

export interface ComplexGeometry {
  curves: BezierCurve[];
  organicShapes: OrganicShape[];
  interlockingSystems: InterlockingSystem[];
  artisticElements: ArtisticElement[];
}

export interface BezierCurve {
  id: string;
  controlPoints: { x: number; y: number }[];
  segments: number;
  developable: boolean; // Can be flattened for laser cutting
}

export interface OrganicShape {
  id: string;
  shapeType: 'parametric' | 'imported' | 'hand-drawn';
  parameters?: { [key: string]: number };
  pathData: string; // SVG path data
  manufacturabilityCheck: {
    isValid: boolean;
    minRadius: number;
    warnings: string[];
  };
}

export interface InterlockingSystem {
  id: string;
  systemType: 'puzzle' | 'modular' | 'assembly';
  parts: InterlockingPart[];
  assemblyInstructions: AssemblyStep[];
}

export interface InterlockingPart {
  id: string;
  name: string;
  pathData: string;
  connections: Connection[];
  quantity: number;
}

export interface Connection {
  type: 'tab' | 'slot' | 'pin' | 'friction';
  position: { x: number; y: number };
  size: { width: number; height: number };
  tolerance: number;
  connectsTo: string[]; // IDs of compatible parts
}

export interface AssemblyStep {
  stepNumber: number;
  instruction: string;
  partIds: string[];
  illustration?: string; // Base64 or URL to illustration
}

export interface ArtisticElement {
  id: string;
  type: 'pattern' | 'filigree' | 'cutout' | 'inlay';
  pathData: string;
  structural: boolean; // Whether it affects structural integrity
  layer: 'background' | 'foreground' | 'overlay';
}

export interface AdvancedBoxPanel extends BoxPanel {
  advancedFeatures?: {
    hingeAttachments?: HingeConfiguration[];
    livingHingeRegions?: LivingHingeRegion[];
    complexCuts?: ComplexCut[];
    assemblyMarkers?: AssemblyMarker[];
  };
}

export interface LivingHingeRegion {
  id: string;
  startPoint: { x: number; y: number };
  endPoint: { x: number; y: number };
  config: LivingHingeConfig;
  bendDirection: 'up' | 'down' | 'left' | 'right';
}

export interface ComplexCut {
  id: string;
  type: 'curve' | 'organic' | 'pattern';
  pathData: string;
  cutOrder: number;
}

export interface AssemblyMarker {
  id: string;
  position: { x: number; y: number };
  type: 'alignment' | 'reference' | 'fold' | 'glue';
  label?: string;
}

// Extended BoxDesign interface with advanced features
export interface AdvancedBoxDesign extends BoxDesign {
  advancedFeatures: {
    hinges?: HingeConfiguration[];
    dividerSystem?: DividerSystem;
    livingHinges?: LivingHingeConfig[];
    complexGeometry?: ComplexGeometry;
    multiPanelAssembly?: {
      panels: AdvancedBoxPanel[];
      assemblySequence: AssemblyStep[];
    };
  };
}

// Component props
export interface BaseComponentProps {
  className?: string;
  children?: React.ReactNode;
}