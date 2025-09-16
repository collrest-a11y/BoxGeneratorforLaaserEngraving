-- Development data for Laser Engraving Suite
-- This script inserts sample data for development and testing

-- Insert sample users (passwords are hashed version of 'password123')
INSERT INTO users (id, email, username, password_hash, first_name, last_name, is_verified) VALUES
    (
        '550e8400-e29b-41d4-a716-446655440001',
        'admin@example.com',
        'admin',
        '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewLB5RBYm1d.GR/y',
        'Admin',
        'User',
        true
    ),
    (
        '550e8400-e29b-41d4-a716-446655440002',
        'user@example.com',
        'testuser',
        '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewLB5RBYm1d.GR/y',
        'Test',
        'User',
        true
    ),
    (
        '550e8400-e29b-41d4-a716-446655440003',
        'designer@example.com',
        'designer',
        '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewLB5RBYm1d.GR/y',
        'Design',
        'Professional',
        true
    );

-- Insert sample projects
INSERT INTO projects (id, user_id, name, description, settings) VALUES
    (
        '660e8400-e29b-41d4-a716-446655440001',
        '550e8400-e29b-41d4-a716-446655440001',
        'Sample Box Design',
        'A basic box design for laser cutting',
        '{"material": "plywood", "thickness": 3, "kerf": 0.1}'
    ),
    (
        '660e8400-e29b-41d4-a716-446655440002',
        '550e8400-e29b-41d4-a716-446655440002',
        'Custom Enclosure',
        'Custom electronics enclosure project',
        '{"material": "acrylic", "thickness": 5, "kerf": 0.15}'
    ),
    (
        '660e8400-e29b-41d4-a716-446655440003',
        '550e8400-e29b-41d4-a716-446655440003',
        'Jewelry Box',
        'Elegant jewelry box with compartments',
        '{"material": "oak", "thickness": 6, "kerf": 0.08}'
    );

-- Insert sample files
INSERT INTO files (id, project_id, user_id, filename, original_filename, file_path, file_size, mime_type, file_hash, metadata) VALUES
    (
        '770e8400-e29b-41d4-a716-446655440001',
        '660e8400-e29b-41d4-a716-446655440001',
        '550e8400-e29b-41d4-a716-446655440001',
        'sample_box_001.svg',
        'my_box_design.svg',
        '/uploads/sample_box_001.svg',
        2048,
        'image/svg+xml',
        'a1b2c3d4e5f6789012345678901234567890abcd',
        '{"dimensions": {"width": 100, "height": 80, "depth": 60}, "joints": "finger"}'
    ),
    (
        '770e8400-e29b-41d4-a716-446655440002',
        '660e8400-e29b-41d4-a716-446655440002',
        '550e8400-e29b-41d4-a716-446655440002',
        'enclosure_002.dxf',
        'electronics_case.dxf',
        '/uploads/enclosure_002.dxf',
        4096,
        'application/dxf',
        'b2c3d4e5f6789012345678901234567890abcde',
        '{"dimensions": {"width": 120, "height": 80, "depth": 40}, "features": ["ventilation", "mounting_holes"]}'
    );

-- Insert sample audit logs
INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details, ip_address) VALUES
    (
        '550e8400-e29b-41d4-a716-446655440001',
        'CREATE',
        'project',
        '660e8400-e29b-41d4-a716-446655440001',
        '{"project_name": "Sample Box Design"}',
        '127.0.0.1'
    ),
    (
        '550e8400-e29b-41d4-a716-446655440001',
        'UPLOAD',
        'file',
        '770e8400-e29b-41d4-a716-446655440001',
        '{"filename": "sample_box_001.svg", "size": 2048}',
        '127.0.0.1'
    ),
    (
        '550e8400-e29b-41d4-a716-446655440002',
        'LOGIN',
        'user',
        '550e8400-e29b-41d4-a716-446655440002',
        '{"login_method": "email"}',
        '192.168.1.100'
    );