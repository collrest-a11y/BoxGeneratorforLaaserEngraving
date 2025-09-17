/**
 * Comprehensive tests for joint compatibility matrix system
 * Tests compatibility checking and contextual analysis
 */

import {
  EnhancedJointCompatibility,
} from '../jointCompatibility';
import type {
  JointType,
  MaterialGeometry,
  JointApplicationContext,
} from '@/types/geometry';

describe('EnhancedJointCompatibility', () => {
  const standardMaterial: MaterialGeometry = {
    thickness: 4,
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

  const thickMaterial: MaterialGeometry = {
    thickness: 10,
    kerf: 0.15,
    burn: 0.075,
    minFeatureSize: 0.15,
  };

  const baseContext: JointApplicationContext = {
    edgeLength: 50,
    material: standardMaterial,
    structuralRequirement: 'medium',
    assemblyFrequency: 'occasional',
    aestheticRequirement: 'functional',
    environmentalFactors: {
      humidity: false,
      temperature: false,
      stress: false,
    },
  };

  describe('checkCompatibility', () => {
    it('should rate finger joint compatibility highly', () => {
      const result = EnhancedJointCompatibility.checkCompatibility(
        'finger' as JointType,
        'finger' as JointType,
        baseContext
      );

      expect(result.compatible).toBe(true);
      expect(result.score).toBeGreaterThan(80);
      expect(result.warnings).toEqual([]);
    });

    it('should rate tab-groove compatibility highly', () => {
      const result = EnhancedJointCompatibility.checkCompatibility(
        'tab' as JointType,
        'groove' as JointType,
        baseContext
      );

      expect(result.compatible).toBe(true);
      expect(result.score).toBeGreaterThan(80);
    });

    it('should rate living hinge with none compatibility perfectly', () => {
      const result = EnhancedJointCompatibility.checkCompatibility(
        'living_hinge' as JointType,
        'none' as JointType,
        baseContext
      );

      expect(result.compatible).toBe(true);
      expect(result.score).toBe(100);
    });

    it('should rate incompatible joints poorly', () => {
      const result = EnhancedJointCompatibility.checkCompatibility(
        'finger' as JointType,
        'living_hinge' as JointType,
        baseContext
      );

      expect(result.compatible).toBe(false);
      expect(result.score).toBeLessThan(50);
    });

    it('should adjust score for heavy structural requirements', () => {
      const heavyContext: JointApplicationContext = {
        ...baseContext,
        structuralRequirement: 'heavy',
      };

      const fingerResult = EnhancedJointCompatibility.checkCompatibility(
        'finger' as JointType,
        'finger' as JointType,
        heavyContext
      );

      const hingeResult = EnhancedJointCompatibility.checkCompatibility(
        'living_hinge' as JointType,
        'none' as JointType,
        heavyContext
      );

      // Finger joints should get bonus for heavy loads
      expect(fingerResult.score).toBeGreaterThan(90);

      // Living hinges should get penalty and warning
      expect(hingeResult.score).toBeLessThan(90);
      expect(hingeResult.warnings.length).toBeGreaterThan(0);
      expect(hingeResult.warnings[0]).toContain('heavy structural loads');
    });

    it('should adjust score for dovetails in heavy applications', () => {
      const heavyContext: JointApplicationContext = {
        ...baseContext,
        structuralRequirement: 'heavy',
        material: thickMaterial,
      };

      const result = EnhancedJointCompatibility.checkCompatibility(
        'dovetail' as JointType,
        'dovetail' as JointType,
        heavyContext
      );

      expect(result.score).toBeGreaterThan(100); // Should get bonus
    });

    it('should penalize dovetails in thin materials', () => {
      const thinContext: JointApplicationContext = {
        ...baseContext,
        material: thinMaterial,
      };

      const result = EnhancedJointCompatibility.checkCompatibility(
        'dovetail' as JointType,
        'dovetail' as JointType,
        thinContext
      );

      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.warnings[0]).toContain('fragile in thin materials');
    });

    it('should favor T-slots for frequent assembly', () => {
      const frequentContext: JointApplicationContext = {
        ...baseContext,
        assemblyFrequency: 'frequent',
      };

      const tSlotResult = EnhancedJointCompatibility.checkCompatibility(
        't_slot' as JointType,
        't_slot' as JointType,
        frequentContext
      );

      const dovetailResult = EnhancedJointCompatibility.checkCompatibility(
        'dovetail' as JointType,
        'dovetail' as JointType,
        frequentContext
      );

      expect(tSlotResult.score).toBeGreaterThan(100); // Should get bonus
      expect(dovetailResult.warnings.length).toBeGreaterThan(0);
      expect(dovetailResult.warnings[0]).toContain('frequent assembly');
    });

    it('should boost decorative joints for artistic applications', () => {
      const artisticContext: JointApplicationContext = {
        ...baseContext,
        aestheticRequirement: 'artistic',
      };

      const puzzleResult = EnhancedJointCompatibility.checkCompatibility(
        'puzzle' as JointType,
        'puzzle' as JointType,
        artisticContext
      );

      const dovetailResult = EnhancedJointCompatibility.checkCompatibility(
        'dovetail' as JointType,
        'dovetail' as JointType,
        artisticContext
      );

      expect(puzzleResult.score).toBeGreaterThan(100); // Should get artistic bonus
      expect(dovetailResult.score).toBeGreaterThan(100); // Should also get bonus
    });

    it('should apply environmental adjustments', () => {
      const humidContext: JointApplicationContext = {
        ...baseContext,
        environmentalFactors: {
          humidity: true,
          temperature: false,
          stress: false,
        },
      };

      const hingeResult = EnhancedJointCompatibility.checkCompatibility(
        'living_hinge' as JointType,
        'none' as JointType,
        humidContext
      );

      expect(hingeResult.warnings.length).toBeGreaterThan(0);
      expect(hingeResult.warnings.some(w => w.includes('humidity'))).toBe(true);
    });

    it('should handle stress environment factors', () => {
      const stressContext: JointApplicationContext = {
        ...baseContext,
        environmentalFactors: {
          humidity: false,
          temperature: false,
          stress: true,
        },
      };

      const fingerResult = EnhancedJointCompatibility.checkCompatibility(
        'finger' as JointType,
        'finger' as JointType,
        stressContext
      );

      const dovetailResult = EnhancedJointCompatibility.checkCompatibility(
        'dovetail' as JointType,
        'dovetail' as JointType,
        stressContext
      );

      expect(fingerResult.score).toBeGreaterThan(100); // Should get stress bonus
      expect(dovetailResult.score).toBeGreaterThan(115); // Should get larger bonus
    });
  });

  describe('getRecommendedJoint', () => {
    it('should recommend dovetails for heavy structural loads in thick material', () => {
      const heavyContext: JointApplicationContext = {
        ...baseContext,
        structuralRequirement: 'heavy',
        material: thickMaterial,
      };

      const recommendation = EnhancedJointCompatibility.getRecommendedJoint(heavyContext);

      expect(recommendation.primary).toBe('dovetail' as JointType);
      expect(recommendation.alternatives).toContain('finger' as JointType);
      expect(recommendation.reasoning).toContain('maximum strength');
    });

    it('should recommend finger joints for heavy loads in thin material', () => {
      const heavyThinContext: JointApplicationContext = {
        ...baseContext,
        structuralRequirement: 'heavy',
        material: thinMaterial,
      };

      const recommendation = EnhancedJointCompatibility.getRecommendedJoint(heavyThinContext);

      expect(recommendation.primary).toBe('finger' as JointType);
      expect(recommendation.reasoning).toContain('thinner materials');
    });

    it('should recommend T-slots for frequent assembly', () => {
      const frequentContext: JointApplicationContext = {
        ...baseContext,
        assemblyFrequency: 'frequent',
      };

      const recommendation = EnhancedJointCompatibility.getRecommendedJoint(frequentContext);

      expect(recommendation.primary).toBe('t_slot' as JointType);
      expect(recommendation.reasoning).toContain('repeated assembly');
    });

    it('should recommend puzzle joints for artistic applications', () => {
      const artisticContext: JointApplicationContext = {
        ...baseContext,
        aestheticRequirement: 'artistic',
      };

      const recommendation = EnhancedJointCompatibility.getRecommendedJoint(artisticContext);

      expect(recommendation.primary).toBe('puzzle' as JointType);
      expect(recommendation.reasoning).toContain('aesthetic appeal');
    });

    it('should recommend living hinges for decorative light applications', () => {
      const decorativeContext: JointApplicationContext = {
        ...baseContext,
        aestheticRequirement: 'decorative',
        structuralRequirement: 'light',
      };

      const recommendation = EnhancedJointCompatibility.getRecommendedJoint(decorativeContext);

      expect(recommendation.primary).toBe('living_hinge' as JointType);
      expect(recommendation.reasoning).toContain('flexible');
    });

    it('should default to finger joints for balanced requirements', () => {
      const recommendation = EnhancedJointCompatibility.getRecommendedJoint(baseContext);

      expect(recommendation.primary).toBe('finger' as JointType);
      expect(recommendation.reasoning).toContain('balance');
    });
  });

  describe('generateCompatibilityReport', () => {
    it('should generate comprehensive report for multiple joints', () => {
      const joints: JointType[] = ['finger', 'tab', 'groove', 'dovetail'];

      const report = EnhancedJointCompatibility.generateCompatibilityReport(
        joints,
        baseContext
      );

      expect(report.overallCompatibility).toBeGreaterThan(0);
      expect(report.pairings.length).toBe(6); // C(4,2) = 6 pairings
      expect(report.warnings).toBeDefined();
      expect(report.recommendations).toBeDefined();

      // Verify pairing structure
      const firstPairing = report.pairings[0];
      expect(firstPairing.joint1).toBeDefined();
      expect(firstPairing.joint2).toBeDefined();
      expect(firstPairing.compatibility.score).toBeGreaterThanOrEqual(0);
      expect(firstPairing.compatibility.score).toBeLessThanOrEqual(100);
    });

    it('should identify highly compatible joint sets', () => {
      const compatibleJoints: JointType[] = ['finger', 'finger'];

      const report = EnhancedJointCompatibility.generateCompatibilityReport(
        compatibleJoints,
        baseContext
      );

      expect(report.overallCompatibility).toBeGreaterThan(80);
      expect(report.pairings[0].compatibility.compatible).toBe(true);
    });

    it('should identify incompatible joint sets', () => {
      const incompatibleJoints: JointType[] = ['finger', 'living_hinge'];

      const report = EnhancedJointCompatibility.generateCompatibilityReport(
        incompatibleJoints,
        baseContext
      );

      expect(report.overallCompatibility).toBeLessThan(50);
      expect(report.pairings[0].compatibility.compatible).toBe(false);
    });

    it('should aggregate warnings and recommendations', () => {
      const problematicContext: JointApplicationContext = {
        ...baseContext,
        material: thinMaterial,
        structuralRequirement: 'heavy',
        assemblyFrequency: 'frequent',
      };

      const joints: JointType[] = ['dovetail', 't_slot', 'living_hinge'];

      const report = EnhancedJointCompatibility.generateCompatibilityReport(
        joints,
        problematicContext
      );

      expect(report.warnings.length).toBeGreaterThan(0);
      expect(report.recommendations.length).toBeGreaterThan(0);

      // Should not have duplicate warnings
      const uniqueWarnings = new Set(report.warnings);
      expect(uniqueWarnings.size).toBe(report.warnings.length);
    });
  });

  describe('getComplementaryJoint', () => {
    it('should return correct complementary joints', () => {
      const fingerComplements = EnhancedJointCompatibility.getComplementaryJoint('finger' as JointType);
      const tabComplements = EnhancedJointCompatibility.getComplementaryJoint('tab' as JointType);
      const grooveComplements = EnhancedJointCompatibility.getComplementaryJoint('groove' as JointType);
      const hingeComplements = EnhancedJointCompatibility.getComplementaryJoint('living_hinge' as JointType);

      expect(fingerComplements).toContain('finger' as JointType); // Self-mating
      expect(tabComplements).toContain('groove' as JointType);
      expect(grooveComplements).toContain('tab' as JointType);
      expect(hingeComplements).toContain('none' as JointType);
    });

    it('should handle all joint types', () => {
      const allJointTypes: JointType[] = [
        'finger',
        'tab',
        'groove',
        'living_hinge',
        'dovetail',
        't_slot',
        'puzzle',
        'none'
      ];

      allJointTypes.forEach(jointType => {
        const complements = EnhancedJointCompatibility.getComplementaryJoint(jointType);
        expect(complements).toBeDefined();
        expect(Array.isArray(complements)).toBe(true);
        expect(complements.length).toBeGreaterThan(0);
      });
    });

    it('should return none for unknown joint types', () => {
      const unknownComplements = EnhancedJointCompatibility.getComplementaryJoint('unknown' as any);
      expect(unknownComplements).toContain('none' as JointType);
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('should handle extreme material properties', () => {
      const extremeMaterial: MaterialGeometry = {
        thickness: 0.5, // Very thin
        kerf: 0.5, // Very large kerf
        burn: 0.25,
        minFeatureSize: 1.0, // Very large minimum feature
      };

      const extremeContext: JointApplicationContext = {
        ...baseContext,
        material: extremeMaterial,
      };

      const result = EnhancedJointCompatibility.checkCompatibility(
        'finger' as JointType,
        'finger' as JointType,
        extremeContext
      );

      expect(result).toBeDefined();
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(100);
    });

    it('should handle empty joint arrays in compatibility report', () => {
      const report = EnhancedJointCompatibility.generateCompatibilityReport(
        [],
        baseContext
      );

      expect(report.overallCompatibility).toBe(0);
      expect(report.pairings).toEqual([]);
      expect(report.warnings).toEqual([]);
      expect(report.recommendations).toEqual([]);
    });

    it('should handle single joint in compatibility report', () => {
      const report = EnhancedJointCompatibility.generateCompatibilityReport(
        ['finger' as JointType],
        baseContext
      );

      expect(report.overallCompatibility).toBe(0); // No pairings
      expect(report.pairings).toEqual([]);
    });

    it('should clamp scores to valid range', () => {
      // Test with extreme context that might push scores outside 0-100
      const extremeContext: JointApplicationContext = {
        ...baseContext,
        structuralRequirement: 'heavy',
        assemblyFrequency: 'permanent',
        aestheticRequirement: 'artistic',
        environmentalFactors: {
          humidity: false,
          temperature: false,
          stress: true,
        },
      };

      const result = EnhancedJointCompatibility.checkCompatibility(
        'dovetail' as JointType,
        'dovetail' as JointType,
        extremeContext
      );

      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(100);
    });
  });
});