/**
 * Comprehensive tests for specialized joint systems
 * Tests dovetails, T-slots, and puzzle joints
 */

import {
  DovetailGenerator,
  TSlotGenerator,
  PuzzleJointGenerator,
  SpecializedJointUtils,
} from '../specializedJoints';
import type {
  MaterialGeometry,
  DovetailSettings,
  TSlotSettings,
  PuzzleJointSettings,
} from '@/types/geometry';

describe('DovetailGenerator', () => {
  const standardMaterial: MaterialGeometry = {
    thickness: 6,
    kerf: 0.1,
    burn: 0.05,
    minFeatureSize: 0.1,
  };

  const thinMaterial: MaterialGeometry = {
    thickness: 2,
    kerf: 0.05,
    burn: 0.025,
    minFeatureSize: 0.05,
  };

  describe('generateDovetail', () => {
    it('should generate dovetail tails successfully', () => {
      const settings: DovetailSettings = {
        angle: 14,
        tailWidth: 10,
        pinWidth: 8,
        depth: 5,
        count: 3,
        tapering: true,
      };

      const result = DovetailGenerator.generateDovetail(
        60, // edge length
        settings,
        standardMaterial,
        true // generate tails
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(3); // Should have 3 tails
      expect(result.warnings).toEqual([]);

      // Verify tail structure
      const firstTail = result.data![0];
      expect(firstTail.type).toBe('cut');
      expect(firstTail.kerfCompensated).toBe(true);
      expect(firstTail.commands.length).toBe(5); // M, L, L, L, Z
    });

    it('should generate dovetail pins successfully', () => {
      const settings: DovetailSettings = {
        angle: 14,
        tailWidth: 10,
        pinWidth: 8,
        depth: 5,
        count: 3,
        tapering: true,
      };

      const result = DovetailGenerator.generateDovetail(
        60,
        settings,
        standardMaterial,
        false // generate pins
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(3); // Should have 3 pins

      // Verify pin structure includes tolerance
      const firstPin = result.data![0];
      expect(firstPin.type).toBe('cut');
      expect(firstPin.kerfCompensated).toBe(false); // Tolerance already included
      expect(firstPin.commands.length).toBe(5); // M, L, L, L, Z
    });

    it('should handle non-tapering dovetails', () => {
      const settings: DovetailSettings = {
        angle: 15,
        tailWidth: 8,
        pinWidth: 6,
        depth: 4,
        count: 2,
        tapering: false,
      };

      const result = DovetailGenerator.generateDovetail(
        30,
        settings,
        standardMaterial,
        true
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(2);

      // Non-tapering should still generate valid paths
      const tail = result.data![0];
      expect(tail.commands.length).toBe(5);
    });

    it('should reject invalid angles', () => {
      const settings: DovetailSettings = {
        angle: 25, // Too large
        tailWidth: 10,
        pinWidth: 8,
        depth: 5,
        count: 3,
        tapering: true,
      };

      const result = DovetailGenerator.generateDovetail(
        60,
        settings,
        standardMaterial,
        true
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error!.message).toContain('angle must be between 5 and 20 degrees');
    });

    it('should reject depth too large for material', () => {
      const settings: DovetailSettings = {
        angle: 14,
        tailWidth: 10,
        pinWidth: 8,
        depth: 6, // Larger than 90% of material thickness
        count: 3,
        tapering: true,
      };

      const result = DovetailGenerator.generateDovetail(
        60,
        settings,
        standardMaterial,
        true
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error!.message).toContain('too large for material thickness');
    });

    it('should reject pattern too wide for edge', () => {
      const settings: DovetailSettings = {
        angle: 14,
        tailWidth: 20, // Very wide tails
        pinWidth: 15,
        depth: 4,
        count: 3,
        tapering: true,
      };

      const result = DovetailGenerator.generateDovetail(
        50, // Not enough space for 3 wide tails
        settings,
        standardMaterial,
        true
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error!.message).toContain('too wide for edge length');
    });

    it('should provide proper presets', () => {
      const presets = DovetailGenerator.getPresets();

      expect(presets).toHaveProperty('standard');
      expect(presets).toHaveProperty('fine');
      expect(presets).toHaveProperty('robust');

      // Verify standard preset
      const standard = presets.standard;
      expect(standard.angle).toBe(14);
      expect(standard.tapering).toBe(true);
      expect(standard.count).toBe(3);

      // Verify fine preset has smaller dimensions
      const fine = presets.fine;
      expect(fine.tailWidth).toBeLessThan(standard.tailWidth);
      expect(fine.count).toBeGreaterThan(standard.count);
    });
  });
});

describe('TSlotGenerator', () => {
  const standardMaterial: MaterialGeometry = {
    thickness: 8,
    kerf: 0.1,
    burn: 0.05,
    minFeatureSize: 0.1,
  };

  describe('generateTSlot', () => {
    it('should generate T-slot profile successfully', () => {
      const settings: TSlotSettings = {
        slotWidth: 2,
        slotDepth: 6,
        headWidth: 8,
        neckWidth: 4,
        tolerance: 0.1,
      };

      const result = TSlotGenerator.generateTSlot(
        50,
        settings,
        standardMaterial,
        true // generate slot
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(1);

      const slot = result.data![0];
      expect(slot.type).toBe('cut');
      expect(slot.kerfCompensated).toBe(false); // Tolerance already included
      expect(slot.commands.length).toBe(9); // T-slot shape has 9 vertices
    });

    it('should generate T-tab profile successfully', () => {
      const settings: TSlotSettings = {
        slotWidth: 2,
        slotDepth: 6,
        headWidth: 8,
        neckWidth: 4,
        tolerance: 0.1,
      };

      const result = TSlotGenerator.generateTSlot(
        50,
        settings,
        standardMaterial,
        false // generate tab
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(1);

      const tab = result.data![0];
      expect(tab.type).toBe('cut');
      expect(tab.kerfCompensated).toBe(true);
      expect(tab.commands.length).toBe(9); // T-tab shape has 9 vertices
    });

    it('should reject invalid head/neck width ratio', () => {
      const settings: TSlotSettings = {
        slotWidth: 2,
        slotDepth: 6,
        headWidth: 4, // Same as neck width
        neckWidth: 4,
        tolerance: 0.1,
      };

      const result = TSlotGenerator.generateTSlot(
        50,
        settings,
        standardMaterial,
        true
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error!.message).toContain('head width must be greater than neck width');
    });

    it('should reject depth too large for material', () => {
      const settings: TSlotSettings = {
        slotWidth: 2,
        slotDepth: 7, // Too deep for 8mm material
        headWidth: 8,
        neckWidth: 4,
        tolerance: 0.1,
      };

      const result = TSlotGenerator.generateTSlot(
        50,
        settings,
        standardMaterial,
        true
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error!.message).toContain('too large for material thickness');
    });

    it('should provide proper presets', () => {
      const presets = TSlotGenerator.getPresets();

      expect(presets).toHaveProperty('standard');
      expect(presets).toHaveProperty('miniature');
      expect(presets).toHaveProperty('heavy_duty');

      // Verify standard preset
      const standard = presets.standard;
      expect(standard.headWidth).toBeGreaterThan(standard.neckWidth);
      expect(standard.slotDepth).toBeGreaterThan(standard.slotWidth);

      // Verify scaling across presets
      const miniature = presets.miniature;
      const heavyDuty = presets.heavy_duty;
      expect(miniature.slotWidth).toBeLessThan(standard.slotWidth);
      expect(heavyDuty.slotWidth).toBeGreaterThan(standard.slotWidth);
    });
  });
});

describe('PuzzleJointGenerator', () => {
  const standardMaterial: MaterialGeometry = {
    thickness: 4,
    kerf: 0.1,
    burn: 0.05,
    minFeatureSize: 0.1,
  };

  describe('generatePuzzleJoint', () => {
    it('should generate jigsaw pattern successfully', () => {
      const settings: PuzzleJointSettings = {
        puzzleType: 'jigsaw',
        complexity: 3,
        lockingFeatures: false,
      };

      const result = PuzzleJointGenerator.generatePuzzleJoint(
        60,
        settings,
        standardMaterial,
        true
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(1);

      const puzzle = result.data![0];
      expect(puzzle.type).toBe('cut');
      expect(puzzle.kerfCompensated).toBe(true);

      // Jigsaw should have arc commands for knobs
      const hasArcs = puzzle.commands.some(cmd => cmd.type === 'A');
      expect(hasArcs).toBe(true);
    });

    it('should generate interlocking pattern successfully', () => {
      const settings: PuzzleJointSettings = {
        puzzleType: 'interlocking',
        complexity: 4,
        lockingFeatures: true,
      };

      const result = PuzzleJointGenerator.generatePuzzleJoint(
        80,
        settings,
        standardMaterial,
        true
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(1);

      const puzzle = result.data![0];
      expect(puzzle.commands.length).toBeGreaterThan(5); // Multiple segments
    });

    it('should handle different complexity levels', () => {
      const simpleSettings: PuzzleJointSettings = {
        puzzleType: 'jigsaw',
        complexity: 1,
        lockingFeatures: false,
      };

      const complexSettings: PuzzleJointSettings = {
        puzzleType: 'jigsaw',
        complexity: 5,
        lockingFeatures: true,
      };

      const simpleResult = PuzzleJointGenerator.generatePuzzleJoint(
        40,
        simpleSettings,
        standardMaterial,
        true
      );

      const complexResult = PuzzleJointGenerator.generatePuzzleJoint(
        100,
        complexSettings,
        standardMaterial,
        true
      );

      expect(simpleResult.success).toBe(true);
      expect(complexResult.success).toBe(true);

      // Complex should have more features
      const simpleCommands = simpleResult.data![0].commands.length;
      const complexCommands = complexResult.data![0].commands.length;
      expect(complexCommands).toBeGreaterThanOrEqual(simpleCommands);
    });

    it('should generate positive and negative variants', () => {
      const settings: PuzzleJointSettings = {
        puzzleType: 'jigsaw',
        complexity: 2,
        lockingFeatures: false,
      };

      const positiveResult = PuzzleJointGenerator.generatePuzzleJoint(
        50,
        settings,
        standardMaterial,
        true
      );

      const negativeResult = PuzzleJointGenerator.generatePuzzleJoint(
        50,
        settings,
        standardMaterial,
        false
      );

      expect(positiveResult.success).toBe(true);
      expect(negativeResult.success).toBe(true);

      // Both should generate valid paths but with different geometries
      expect(positiveResult.data![0].commands.length).toBeGreaterThan(0);
      expect(negativeResult.data![0].commands.length).toBeGreaterThan(0);
    });

    it('should fall back to jigsaw for custom type', () => {
      const settings: PuzzleJointSettings = {
        puzzleType: 'custom',
        complexity: 3,
        lockingFeatures: false,
      };

      const result = PuzzleJointGenerator.generatePuzzleJoint(
        60,
        settings,
        standardMaterial,
        true
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      // Should generate something similar to jigsaw
    });

    it('should handle unknown puzzle type gracefully', () => {
      const settings: PuzzleJointSettings = {
        puzzleType: 'unknown' as any,
        complexity: 2,
        lockingFeatures: false,
      };

      const result = PuzzleJointGenerator.generatePuzzleJoint(
        50,
        settings,
        standardMaterial,
        true
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error!.code).toBe('PUZZLE_ERROR');
    });

    it('should provide proper presets', () => {
      const presets = PuzzleJointGenerator.getPresets();

      expect(presets).toHaveProperty('simple_jigsaw');
      expect(presets).toHaveProperty('complex_jigsaw');
      expect(presets).toHaveProperty('interlocking_simple');
      expect(presets).toHaveProperty('interlocking_complex');

      // Verify complexity progression
      expect(presets.simple_jigsaw.complexity).toBeLessThan(presets.complex_jigsaw.complexity);
      expect(presets.interlocking_simple.complexity).toBeLessThan(presets.interlocking_complex.complexity);

      // Verify type settings
      expect(presets.simple_jigsaw.puzzleType).toBe('jigsaw');
      expect(presets.interlocking_simple.puzzleType).toBe('interlocking');
    });
  });
});

describe('SpecializedJointUtils', () => {
  const standardMaterial: MaterialGeometry = {
    thickness: 5,
    kerf: 0.1,
    burn: 0.05,
    minFeatureSize: 0.1,
  };

  describe('calculateAssemblyClearance', () => {
    it('should provide appropriate clearances for each joint type', () => {
      const dovetailClearance = SpecializedJointUtils.calculateAssemblyClearance(
        standardMaterial,
        'dovetail'
      );
      const tSlotClearance = SpecializedJointUtils.calculateAssemblyClearance(
        standardMaterial,
        't_slot'
      );
      const puzzleClearance = SpecializedJointUtils.calculateAssemblyClearance(
        standardMaterial,
        'puzzle'
      );

      expect(dovetailClearance).toBe(standardMaterial.kerf * 1.5); // Tighter tolerance
      expect(tSlotClearance).toBe(standardMaterial.kerf * 2); // Looser tolerance
      expect(puzzleClearance).toBe(standardMaterial.kerf); // Standard tolerance

      // T-slots should have the loosest tolerance for frequent assembly
      expect(tSlotClearance).toBeGreaterThan(dovetailClearance);
      expect(tSlotClearance).toBeGreaterThan(puzzleClearance);
    });
  });

  describe('validateJointMaterial', () => {
    it('should validate materials for different joint types', () => {
      const thinMaterial: MaterialGeometry = {
        thickness: 1.5, // Very thin
        kerf: 0.05,
        burn: 0.025,
        minFeatureSize: 0.05,
      };

      const dovetailValidation = SpecializedJointUtils.validateJointMaterial(
        'dovetail',
        thinMaterial
      );
      const tSlotValidation = SpecializedJointUtils.validateJointMaterial(
        't_slot',
        thinMaterial
      );
      const puzzleValidation = SpecializedJointUtils.validateJointMaterial(
        'puzzle',
        thinMaterial
      );

      // All should be valid but with warnings for thin material
      expect(dovetailValidation.valid).toBe(true);
      expect(tSlotValidation.valid).toBe(true);
      expect(puzzleValidation.valid).toBe(true);

      expect(dovetailValidation.warnings.length).toBeGreaterThan(0);
      expect(tSlotValidation.warnings.length).toBeGreaterThan(0);
      expect(puzzleValidation.warnings.length).toBeGreaterThan(0);
    });

    it('should invalidate materials with large minimum feature size for puzzle joints', () => {
      const coarseMaterial: MaterialGeometry = {
        thickness: 5,
        kerf: 0.1,
        burn: 0.05,
        minFeatureSize: 1.0, // Very large
      };

      const puzzleValidation = SpecializedJointUtils.validateJointMaterial(
        'puzzle',
        coarseMaterial
      );

      expect(puzzleValidation.valid).toBe(false);
      expect(puzzleValidation.warnings.length).toBeGreaterThan(0);
    });

    it('should handle materials with appropriate characteristics', () => {
      const goodMaterial: MaterialGeometry = {
        thickness: 6,
        kerf: 0.1,
        burn: 0.05,
        minFeatureSize: 0.1,
      };

      const dovetailValidation = SpecializedJointUtils.validateJointMaterial(
        'dovetail',
        goodMaterial
      );

      expect(dovetailValidation.valid).toBe(true);
      expect(dovetailValidation.warnings.length).toBe(0);
    });
  });
});

describe('Integration Tests for Specialized Joints', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 6,
    kerf: 0.1,
    burn: 0.05,
    minFeatureSize: 0.1,
  };

  it('should generate complementary dovetail joints that fit together', () => {
    const settings: DovetailSettings = {
      angle: 14,
      tailWidth: 10,
      pinWidth: 8,
      depth: 4,
      count: 2,
      tapering: true,
    };

    const tailsResult = DovetailGenerator.generateDovetail(
      40,
      settings,
      testMaterial,
      true
    );

    const pinsResult = DovetailGenerator.generateDovetail(
      40,
      settings,
      testMaterial,
      false
    );

    expect(tailsResult.success).toBe(true);
    expect(pinsResult.success).toBe(true);

    // Should have same number of features
    expect(tailsResult.data!.length).toBe(pinsResult.data!.length);
    expect(tailsResult.data!.length).toBe(2);
  });

  it('should generate complementary T-slot joints', () => {
    const settings: TSlotSettings = {
      slotWidth: 2,
      slotDepth: 5,
      headWidth: 6,
      neckWidth: 3,
      tolerance: 0.1,
    };

    const slotResult = TSlotGenerator.generateTSlot(
      30,
      settings,
      testMaterial,
      true
    );

    const tabResult = TSlotGenerator.generateTSlot(
      30,
      settings,
      testMaterial,
      false
    );

    expect(slotResult.success).toBe(true);
    expect(tabResult.success).toBe(true);

    // Both should generate single paths
    expect(slotResult.data!.length).toBe(1);
    expect(tabResult.data!.length).toBe(1);
  });

  it('should handle material constraints consistently across all specialized joints', () => {
    const constrainedMaterial: MaterialGeometry = {
      thickness: 2, // Thin
      kerf: 0.15, // Large kerf
      burn: 0.075,
      minFeatureSize: 0.2, // Large minimum feature
    };

    const dovetailSettings: DovetailSettings = {
      angle: 14,
      tailWidth: 8,
      pinWidth: 6,
      depth: 1, // Shallow for thin material
      count: 2,
      tapering: true,
    };

    const tSlotSettings: TSlotSettings = {
      slotWidth: 1,
      slotDepth: 1.5, // Shallow for thin material
      headWidth: 3,
      neckWidth: 1.5,
      tolerance: 0.15,
    };

    const puzzleSettings: PuzzleJointSettings = {
      puzzleType: 'jigsaw',
      complexity: 1, // Simple for constrained material
      lockingFeatures: false,
    };

    const dovetailResult = DovetailGenerator.generateDovetail(
      25,
      dovetailSettings,
      constrainedMaterial,
      true
    );

    const tSlotResult = TSlotGenerator.generateTSlot(
      25,
      tSlotSettings,
      constrainedMaterial,
      true
    );

    const puzzleResult = PuzzleJointGenerator.generatePuzzleJoint(
      25,
      puzzleSettings,
      constrainedMaterial,
      true
    );

    // All should succeed despite constraints
    expect(dovetailResult.success).toBe(true);
    expect(tSlotResult.success).toBe(true);
    expect(puzzleResult.success).toBe(true);
  });
});