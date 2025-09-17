/**
 * Comprehensive tests for advanced joint systems
 * Tests living hinges, grooves, and advanced finger joint variations
 */

import {
  LivingHingeGenerator,
  GrooveGenerator,
  AdvancedFingerJointGenerator,
} from '../advancedJoints';
import type {
  MaterialGeometry,
  LivingHingeSettings,
  LivingHingePattern,
  GrooveSettings,
  GroovePreset,
  AdvancedFingerJointSettings,
} from '@/types/geometry';

describe('LivingHingeGenerator', () => {
  const standardMaterial: MaterialGeometry = {
    thickness: 3,
    kerf: 0.1,
    burn: 0.05,
    minFeatureSize: 0.1,
  };

  const thinMaterial: MaterialGeometry = {
    thickness: 1.5,
    kerf: 0.05,
    burn: 0.025,
    minFeatureSize: 0.05,
  };

  describe('generateLivingHinge', () => {
    it('should generate parallel cuts pattern successfully', () => {
      const settings: LivingHingeSettings = {
        pattern: LivingHingePattern.PARALLEL_CUTS,
        slotWidth: 0.5,
        gapSpacing: 3,
        marginTop: 2,
        marginBottom: 2,
        flexibilityFactor: 0.5,
        minFeatureSize: 0.1,
      };

      const result = LivingHingeGenerator.generateLivingHinge(
        50, // width
        20, // height
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBeGreaterThan(0);
      expect(result.warnings).toEqual([]);
    });

    it('should generate grid flex pattern for 2D flexibility', () => {
      const settings: LivingHingeSettings = {
        pattern: LivingHingePattern.GRID_FLEX,
        slotWidth: 1,
        gapSpacing: 4,
        marginTop: 2,
        marginBottom: 2,
        flexibilityFactor: 0.8,
        minFeatureSize: 0.1,
        bridgeWidth: 1.5,
      };

      const result = LivingHingeGenerator.generateLivingHinge(
        40,
        30,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBeGreaterThan(1); // Should have both horizontal and vertical cuts
    });

    it('should generate wave pattern correctly', () => {
      const settings: LivingHingeSettings = {
        pattern: LivingHingePattern.WAVE_PATTERN,
        slotWidth: 0.6,
        gapSpacing: 4,
        marginTop: 3,
        marginBottom: 3,
        flexibilityFactor: 0.5,
        minFeatureSize: 0.1,
      };

      const result = LivingHingeGenerator.generateLivingHinge(
        60,
        25,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();

      // Verify paths have proper structure
      const firstPath = result.data![0];
      expect(firstPath.type).toBe('cut');
      expect(firstPath.kerfCompensated).toBe(true);
      expect(firstPath.commands.length).toBeGreaterThan(4);
    });

    it('should generate diamond pattern for enhanced flexibility', () => {
      const settings: LivingHingeSettings = {
        pattern: LivingHingePattern.DIAMOND_PATTERN,
        slotWidth: 0.8,
        gapSpacing: 3,
        marginTop: 1.5,
        marginBottom: 1.5,
        flexibilityFactor: 0.7,
        minFeatureSize: 0.1,
      };

      const result = LivingHingeGenerator.generateLivingHinge(
        45,
        35,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBeGreaterThan(5); // Multiple diamond cuts
    });

    it('should respect minimum feature size constraints', () => {
      const settings: LivingHingeSettings = {
        pattern: LivingHingePattern.PARALLEL_CUTS,
        slotWidth: 0.01, // Very small slot
        gapSpacing: 2,
        marginTop: 1,
        marginBottom: 1,
        flexibilityFactor: 0.5,
        minFeatureSize: 0.1,
      };

      const result = LivingHingeGenerator.generateLivingHinge(
        30,
        15,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      // The generator should have adjusted the slot width to meet minimum feature size
    });

    it('should handle invalid pattern gracefully', () => {
      const settings: LivingHingeSettings = {
        pattern: 'invalid_pattern' as LivingHingePattern,
        slotWidth: 0.5,
        gapSpacing: 3,
        marginTop: 2,
        marginBottom: 2,
        flexibilityFactor: 0.5,
        minFeatureSize: 0.1,
      };

      const result = LivingHingeGenerator.generateLivingHinge(
        50,
        20,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error!.code).toBe('LIVING_HINGE_ERROR');
    });

    it('should provide proper presets', () => {
      const presets = LivingHingeGenerator.getPresets();

      expect(presets).toHaveProperty('light_flex');
      expect(presets).toHaveProperty('medium_flex');
      expect(presets).toHaveProperty('high_flex');
      expect(presets).toHaveProperty('decorative_wave');

      // Verify preset structure
      expect(presets.light_flex.pattern).toBe(LivingHingePattern.PARALLEL_CUTS);
      expect(presets.high_flex.pattern).toBe(LivingHingePattern.GRID_FLEX);
      expect(presets.decorative_wave.pattern).toBe(LivingHingePattern.WAVE_PATTERN);
    });
  });
});

describe('GrooveGenerator', () => {
  const standardMaterial: MaterialGeometry = {
    thickness: 6,
    kerf: 0.1,
    burn: 0.05,
    minFeatureSize: 0.1,
  };

  describe('generateGroove', () => {
    it('should generate groove for 3mm acrylic insert', () => {
      const settings: GrooveSettings = {
        preset: GroovePreset.ACRYLIC_3MM,
        depth: 1.5,
        width: 3.2,
        insetFromEdge: 4,
        cornerRadius: 0.3,
        taperAngle: 2,
      };

      const result = GrooveGenerator.generateGroove(
        100, // edge length
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(1);

      const groovePath = result.data![0];
      expect(groovePath.type).toBe('cut');
      expect(groovePath.kerfCompensated).toBe(true);
    });

    it('should generate square corner groove when radius is zero', () => {
      const settings: GrooveSettings = {
        preset: GroovePreset.CUSTOM,
        depth: 2,
        width: 5,
        insetFromEdge: 3,
        cornerRadius: 0,
      };

      const result = GrooveGenerator.generateGroove(
        80,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();

      const commands = result.data![0].commands;
      // Square groove should not have arc commands
      const hasArcs = commands.some(cmd => cmd.type === 'A');
      expect(hasArcs).toBe(false);
    });

    it('should generate rounded corner groove when radius is specified', () => {
      const settings: GrooveSettings = {
        preset: GroovePreset.CUSTOM,
        depth: 2,
        width: 5,
        insetFromEdge: 3,
        cornerRadius: 1,
      };

      const result = GrooveGenerator.generateGroove(
        80,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();

      const commands = result.data![0].commands;
      // Rounded groove should have arc commands
      const hasArcs = commands.some(cmd => cmd.type === 'A');
      expect(hasArcs).toBe(true);
    });

    it('should reject groove depth exceeding material thickness', () => {
      const settings: GrooveSettings = {
        preset: GroovePreset.CUSTOM,
        depth: 7, // Greater than material thickness
        width: 3,
        insetFromEdge: 2,
        cornerRadius: 0,
      };

      const result = GrooveGenerator.generateGroove(
        50,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error!.message).toContain('exceed material thickness');
    });

    it('should reject groove width below minimum feature size', () => {
      const settings: GrooveSettings = {
        preset: GroovePreset.CUSTOM,
        depth: 1,
        width: 0.05, // Below minimum feature size
        insetFromEdge: 2,
        cornerRadius: 0,
      };

      const result = GrooveGenerator.generateGroove(
        50,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error!.message).toContain('too small for material constraints');
    });

    it('should provide proper presets for acrylic thicknesses', () => {
      const presets = GrooveGenerator.getPresets();

      expect(presets).toHaveProperty(GroovePreset.ACRYLIC_2MM);
      expect(presets).toHaveProperty(GroovePreset.ACRYLIC_3MM);
      expect(presets).toHaveProperty(GroovePreset.ACRYLIC_5MM);
      expect(presets).toHaveProperty(GroovePreset.CUSTOM);

      // Verify 2mm preset
      const preset2mm = presets[GroovePreset.ACRYLIC_2MM];
      expect(preset2mm.width).toBe(2.2); // Slightly larger than 2mm for fit
      expect(preset2mm.depth).toBe(1.0);

      // Verify 5mm preset
      const preset5mm = presets[GroovePreset.ACRYLIC_5MM];
      expect(preset5mm.width).toBe(5.2);
      expect(preset5mm.depth).toBe(2.5);
    });
  });
});

describe('AdvancedFingerJointGenerator', () => {
  const standardMaterial: MaterialGeometry = {
    thickness: 3,
    kerf: 0.1,
    burn: 0.05,
    minFeatureSize: 0.1,
  };

  describe('generateAdvancedFingerJoint', () => {
    it('should generate dog-bone finger joints', () => {
      const settings: AdvancedFingerJointSettings = {
        variation: 'dog_bone',
        space: 5,
        finger: 5,
        extra_length: 0,
        play: 0.1,
        surroundingspaces: 2,
        height: 3,
        dogBoneRadius: 0.5,
      };

      const result = AdvancedFingerJointGenerator.generateAdvancedFingerJoint(
        50,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBeGreaterThan(0);

      // Verify dog-bone features (arc commands for relief cuts)
      const firstPath = result.data![0];
      const hasArcs = firstPath.commands.some(cmd => cmd.type === 'A');
      expect(hasArcs).toBe(true);
    });

    it('should generate decorative finger joints', () => {
      const settings: AdvancedFingerJointSettings = {
        variation: 'decorative',
        space: 4,
        finger: 6,
        extra_length: 0,
        play: 0.1,
        surroundingspaces: 2,
        height: 3,
        decorativePattern: 'chamfer',
      };

      const result = AdvancedFingerJointGenerator.generateAdvancedFingerJoint(
        60,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBeGreaterThan(0);
    });

    it('should generate offset finger joints', () => {
      const settings: AdvancedFingerJointSettings = {
        variation: 'offset',
        space: 5,
        finger: 5,
        extra_length: 0,
        play: 0.1,
        surroundingspaces: 2,
        height: 3,
        offsetAmount: 1,
      };

      const result = AdvancedFingerJointGenerator.generateAdvancedFingerJoint(
        40,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBeGreaterThan(0);
    });

    it('should fall back to standard finger joints for unknown variation', () => {
      const settings: AdvancedFingerJointSettings = {
        variation: 'unknown' as any,
        space: 5,
        finger: 5,
        extra_length: 0,
        play: 0.1,
        surroundingspaces: 2,
        height: 3,
      };

      const result = AdvancedFingerJointGenerator.generateAdvancedFingerJoint(
        30,
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      // Should generate standard finger joints without special features
    });

    it('should handle very small edge lengths', () => {
      const settings: AdvancedFingerJointSettings = {
        variation: 'standard',
        space: 5,
        finger: 5,
        extra_length: 0,
        play: 0.1,
        surroundingspaces: 2,
        height: 3,
      };

      const result = AdvancedFingerJointGenerator.generateAdvancedFingerJoint(
        8, // Very small edge
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      // Should generate at least one finger even for small edges
      expect(result.data!.length).toBeGreaterThanOrEqual(1);
    });

    it('should properly calculate finger positions', () => {
      const settings: AdvancedFingerJointSettings = {
        variation: 'standard',
        space: 3,
        finger: 4,
        extra_length: 0,
        play: 0.1,
        surroundingspaces: 2,
        height: 3,
      };

      const result = AdvancedFingerJointGenerator.generateAdvancedFingerJoint(
        28, // 4 fingers with 3 spaces
        settings,
        standardMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(4); // Should have exactly 4 fingers

      // Verify finger positioning
      const fingers = result.data!;
      for (let i = 0; i < fingers.length; i++) {
        const expectedX = i * (settings.finger + settings.space);
        const firstCommand = fingers[i].commands[0];
        if (firstCommand.type === 'M') {
          expect(firstCommand.point.x).toBeCloseTo(expectedX, 1);
        }
      }
    });
  });
});

describe('Integration Tests', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 4,
    kerf: 0.1,
    burn: 0.05,
    minFeatureSize: 0.1,
  };

  it('should combine living hinge with finger joints in a box design', () => {
    // Test that we can generate both types of joints for a single box design
    const hingeSettings: LivingHingeSettings = {
      pattern: LivingHingePattern.PARALLEL_CUTS,
      slotWidth: 0.5,
      gapSpacing: 3,
      marginTop: 2,
      marginBottom: 2,
      flexibilityFactor: 0.6,
      minFeatureSize: 0.1,
    };

    const fingerSettings: AdvancedFingerJointSettings = {
      variation: 'dog_bone',
      space: 4,
      finger: 4,
      extra_length: 0,
      play: 0.1,
      surroundingspaces: 2,
      height: 4,
      dogBoneRadius: 0.3,
    };

    const hingeResult = LivingHingeGenerator.generateLivingHinge(
      100,
      20,
      hingeSettings,
      testMaterial
    );

    const fingerResult = AdvancedFingerJointGenerator.generateAdvancedFingerJoint(
      100,
      fingerSettings,
      testMaterial
    );

    expect(hingeResult.success).toBe(true);
    expect(fingerResult.success).toBe(true);

    // Both should generate valid paths
    expect(hingeResult.data!.length).toBeGreaterThan(0);
    expect(fingerResult.data!.length).toBeGreaterThan(0);
  });

  it('should handle material constraints consistently across joint types', () => {
    const constrainedMaterial: MaterialGeometry = {
      thickness: 1, // Very thin
      kerf: 0.2, // Large kerf
      burn: 0.1,
      minFeatureSize: 0.3, // Large minimum feature
    };

    // All joint types should handle the constrained material gracefully
    const hingeSettings: LivingHingeSettings = {
      pattern: LivingHingePattern.PARALLEL_CUTS,
      slotWidth: 0.1, // Smaller than min feature size
      gapSpacing: 2,
      marginTop: 1,
      marginBottom: 1,
      flexibilityFactor: 0.5,
      minFeatureSize: 0.3,
    };

    const grooveSettings: GrooveSettings = {
      preset: GroovePreset.CUSTOM,
      depth: 0.5, // Half material thickness
      width: 0.5, // Larger than min feature size
      insetFromEdge: 1,
      cornerRadius: 0,
    };

    const hingeResult = LivingHingeGenerator.generateLivingHinge(
      30,
      10,
      hingeSettings,
      constrainedMaterial
    );

    const grooveResult = GrooveGenerator.generateGroove(
      30,
      grooveSettings,
      constrainedMaterial
    );

    // Both should succeed but adapt to constraints
    expect(hingeResult.success).toBe(true);
    expect(grooveResult.success).toBe(true);
  });
});