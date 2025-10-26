// Backend API using Node.js + Express + MySQL
// File: server.js

const express = require('express');
const multer = require('multer');
const mysql = require('mysql2/promise');
const path = require('path');
const fs = require('fs').promises;
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from the "public" folder
app.use(express.static(path.join(__dirname, 'public')));

// IMPORTANT: Serve uploads directory (this allows /uploads/... URLs to work)
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

// Add this line after your existing static file configurations
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Database Configuration
require('dotenv').config();

const dbConfig = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
};

// Create MySQL connection pool
const pool = mysql.createPool(dbConfig);

// Create uploads directory if it doesn't exist (inside public folder)
const uploadDir = path.join(__dirname, 'public', 'uploads');
fs.mkdir(uploadDir, { recursive: true });

// Configure Multer for DOCUMENT UPLOAD form
const documentStorage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const timestamp = Date.now().toString();
    const userDir = path.join(uploadDir, 'document-upload', timestamp);
    await fs.mkdir(userDir, { recursive: true });
    cb(null, userDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${file.fieldname}_${Date.now()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

// Configure Multer for FEEDBACK form (if it has file uploads)
const feedbackStorage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const timestamp = Date.now().toString();
    const userDir = path.join(uploadDir, 'feedback-form', timestamp);
    await fs.mkdir(userDir, { recursive: true });
    cb(null, userDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `attachment_${Date.now()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only PDF and images are allowed.'), false);
  }
};

const documentUpload = multer({
  storage: documentStorage,
  fileFilter: fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 } // 10 MB limit
});

const feedbackUpload = multer({
  storage: feedbackStorage,
  fileFilter: fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 } // 5 MB limit
});

// Database initialization
async function initDatabase() {
  const connection = await pool.getConnection();
  
  try {
    // Create database if it doesn't exist
    await connection.query(`CREATE DATABASE IF NOT EXISTS document_uploads`);
    await connection.query(`USE document_uploads`);
    
    // Create submissions table for document uploads
    await connection.query(`
      CREATE TABLE IF NOT EXISTS submissions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        sail_p_no VARCHAR(100),
        aadhar_card_path VARCHAR(500) NOT NULL,
        pan_card_path VARCHAR(500) NOT NULL,
        bank_passbook_path VARCHAR(500) NOT NULL,
        passport_photo_path VARCHAR(500) NOT NULL,
        submission_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        email VARCHAR(255),
        ip_address VARCHAR(45),
        status ENUM('pending', 'verified', 'rejected') DEFAULT 'pending',
        notes TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_name (name),
        INDEX idx_sail_p_no (sail_p_no),
        INDEX idx_submission_date (submission_date)
      )
    `);

    // Create employees table 
    // Create employees table for HRIS
    await connection.query(`
      CREATE TABLE IF NOT EXISTS employees (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        sail_p_no VARCHAR(10),
        present_grade VARCHAR(255) NOT NULL,
        present_grade_date DATE,
        designation VARCHAR(255) NOT NULL,
        category VARCHAR(100),
        employment_status VARCHAR(100),
        religion VARCHAR(100),
        qualifications VARCHAR(255),
        dob DATE,
        doj DATE,
        doj_sail DATE,
        transfer_from VARCHAR(255),
        relieving_date DATE,
        pf_no VARCHAR(100),
        marital_status VARCHAR(50),
        blood_group VARCHAR(10),
        father_spouse_name VARCHAR(255),
        home_town VARCHAR(255),
        present_address TEXT,
        permanent_address TEXT,
        email_id VARCHAR(255),
        mobile_no VARCHAR(20),
        e_1 DATE,
        e_2 DATE,
        e_3 DATE,
        e_4 DATE,
        e_5 DATE,
        e_6 DATE,
        e_7 DATE,
        e_8 DATE,
        e_9 DATE,
        submission_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_name (name),
        INDEX idx_project (present_grade),
        INDEX idx_submission_date (submission_date)
    )
`);
    // Create feedback table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS feedback (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        submission_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_email (email),
        INDEX idx_submission_date (submission_date)
      )
    `);

    // Create travel_plans table
    await connection.query(`
     CREATE TABLE IF NOT EXISTS travel_plans (
     id INT AUTO_INCREMENT PRIMARY KEY,
     name VARCHAR(255) NOT NULL,
     sail_p_no VARCHAR(100),
     date_of_travel DATE,
     departure_location VARCHAR(255) NOT NULL,
     departure_time TIME NOT NULL,
     mode_of_travel VARCHAR(100),
     arrival_date DATE NOT NULL,
     arrival_time TIME NOT NULL,
     submission_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     ip_address VARCHAR(45),
     notes TEXT,
     status ENUM('pending', 'verified', 'rejected') DEFAULT 'pending',
     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
     INDEX idx_sail_p_no (sail_p_no),
     INDEX idx_submission_date (submission_date),
     INDEX idx_status (status)
     )
    `);
    
    // Create registration form table
    
    console.log('✅ Database initialized successfully');
  } finally {
    connection.release();
  }
}

// Initialize database on startup
initDatabase().catch(console.error);

// Helper function to convert file path to URL path
function getUrlPath(filePath) {
  // Convert: /path/to/public/uploads/... -> uploads/...
  return filePath
    .replace(/\\/g, '/')  // Convert backslashes to forward slashes
    .split('public/')[1]; // Remove everything before 'public/'
}

// ============================================
// ROUTES FOR SERVING HTML PAGES
// ============================================

// Landing page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Document upload form page
app.get('/forms/document-upload', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'forms', 'document-upload.html'));
});

// Employee form page
app.get('/forms/employee', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'forms', 'employee-form.html'));
});

// Feedback form page
app.get('/forms/feedback-form', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'forms', 'feedback.html'));
});

// Travel plan form page
app.get('/forms/travel-plan', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'forms', 'travel-plan.html'));
});

// Contact form page

// Registration form page

// Admin dashboard page
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'forms', 'admin.html'));
});

// ============================================
// API ENDPOINTS FOR DOCUMENT UPLOAD
// ============================================

// Submit documents
app.post('/api/document-upload/submit', documentUpload.fields([
  { name: 'aadharCard', maxCount: 1 },
  { name: 'panCard', maxCount: 1 },
  { name: 'bankPassbook', maxCount: 1 },
  { name: 'passportPhoto', maxCount: 1 }
]), async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const { name, sailPNo, email } = req.body;
    const files = req.files;
    
    // Validate required fields
    if (!name || !files.aadharCard || !files.panCard || 
        !files.bankPassbook || !files.passportPhoto) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required fields or files' 
      });
    }
    
    // Get client IP
    const ipAddress = req.ip || req.connection.remoteAddress;
    
    // Convert file paths to URL paths (remove 'public/' prefix)
    const aadharPath = getUrlPath(files.aadharCard[0].path);
    const panPath = getUrlPath(files.panCard[0].path);
    const bankPath = getUrlPath(files.bankPassbook[0].path);
    const photoPath = getUrlPath(files.passportPhoto[0].path);
    
    // Insert into database
    const [result] = await connection.query(
      `INSERT INTO submissions 
       (name, sail_p_no, aadhar_card_path, pan_card_path, 
        bank_passbook_path, passport_photo_path, email, ip_address) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        sailPNo || null,
        aadharPath,
        panPath,
        bankPath,
        photoPath,
        email || null,
        ipAddress
      ]
    );
    
    res.json({ 
      success: true, 
      message: 'Documents uploaded successfully',
      submissionId: result.insertId
    });
    
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error uploading documents',
      error: error.message 
    });
  } finally {
    connection.release();
  }
});

// Get all document submissions
app.get('/api/document-upload/submissions', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM submissions ORDER BY submission_date DESC'
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching submissions' 
    });
  } finally {
    connection.release();
  }
});

// ============================================
// API ENDPOINTS FOR EMPLOYEES TABLE
// ============================================

app.post('/api/employee', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const {
      name, sail_p_no, present_grade, present_grade_date, designation,
      category, employment_status, religion, qualifications, dob, doj,
      doj_sail, transfer_from, relieving_date, pf_no, marital_status,
      blood_group, father_spouse_name, home_town, present_address,
      permanent_address, email_id, mobile_no, e_1, e_2, e_3, e_4,
      e_5, e_6, e_7, e_8, e_9
    } = req.body;

    // Validate required fields
    if (!name || !present_grade || !designation) {
      return res.status(400).json({ 
        success: false, 
        message: 'Name, Present Grade, and Designation are required' 
      });
    }

    // Get client IP
    const ipAddress = req.ip || req.connection.remoteAddress;

    // Insert into database
    const [result] = await connection.query(
      `INSERT INTO employees (
        name, sail_p_no, present_grade, present_grade_date, designation,
        category, employment_status, religion, qualifications, dob, doj,
        doj_sail, transfer_from, relieving_date, pf_no, marital_status,
        blood_group, father_spouse_name, home_town, present_address,
        permanent_address, email_id, mobile_no, e_1, e_2, e_3, e_4,
        e_5, e_6, e_7, e_8, e_9
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name, 
        sail_p_no || null, 
        present_grade, 
        present_grade_date || null, 
        designation,
        category || null, 
        employment_status || null, 
        religion || null, 
        qualifications || null,
        dob || null, 
        doj || null, 
        doj_sail || null, 
        transfer_from || null, 
        relieving_date || null,
        pf_no || null, 
        marital_status || null, 
        blood_group || null, 
        father_spouse_name || null,
        home_town || null, 
        present_address || null, 
        permanent_address || null, 
        email_id || null,
        mobile_no || null, 
        e_1 || null, 
        e_2 || null, 
        e_3 || null, 
        e_4 || null, 
        e_5 || null,
        e_6 || null, 
        e_7 || null, 
        e_8 || null, 
        e_9 || null
      ]
    );

    res.json({
      success: true,
      message: 'Employee created successfully',
      employeeId: result.insertId
    });

  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error creating employee',
      error: error.message
    });
  } finally {
    connection.release();
  }
});

// Get all employees
app.get('/api/employees', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM employees ORDER BY submission_date DESC'
    );
    
    res.json({ 
      success: true, 
      data: rows 
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error fetching employees'
    });
  } finally {
    connection.release();
  }
});

// Get single employee by ID
app.get('/api/employee/:id', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM employees WHERE id = ?', 
      [req.params.id]
    );
    
    if (rows.length === 0) {
      return res.status(404).json({ 
        success: false,
        message: 'Employee not found' 
      });
    }
    
    res.json({
      success: true,
      data: rows[0]
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error fetching employee'
    });
  } finally {
    connection.release();
  }
});

// Get employee by SAIL P No
app.get('/api/employee/sail/:sailPNo', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM employees WHERE sail_p_no = ?', 
      [req.params.sailPNo]
    );
    
    if (rows.length === 0) {
      return res.status(404).json({ 
        success: false,
        message: 'Employee not found' 
      });
    }
    
    res.json({
      success: true,
      data: rows[0]
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error fetching employee'
    });
  } finally {
    connection.release();
  }
});

// Update employee
app.put('/api/employee/:id', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const {
      name, sail_p_no, present_grade, present_grade_date, designation,
      category, employment_status, religion, qualifications, dob, doj,
      doj_sail, transfer_from, relieving_date, pf_no, marital_status,
      blood_group, father_spouse_name, home_town, present_address,
      permanent_address, email_id, mobile_no, e_1, e_2, e_3, e_4,
      e_5, e_6, e_7, e_8, e_9
    } = req.body;

    const [result] = await connection.query(
      `UPDATE employees SET
        name = ?, sail_p_no = ?, present_grade = ?, present_grade_date = ?,
        designation = ?, category = ?, employment_status = ?, religion = ?,
        qualifications = ?, dob = ?, doj = ?, doj_sail = ?, transfer_from = ?,
        relieving_date = ?, pf_no = ?, marital_status = ?, blood_group = ?,
        father_spouse_name = ?, home_town = ?, present_address = ?,
        permanent_address = ?, email_id = ?, mobile_no = ?, e_1 = ?, e_2 = ?,
        e_3 = ?, e_4 = ?, e_5 = ?, e_6 = ?, e_7 = ?, e_8 = ?, e_9 = ?
      WHERE id = ?`,
      [
        name, sail_p_no, present_grade, present_grade_date, designation,
        category, employment_status, religion, qualifications, dob, doj,
        doj_sail, transfer_from, relieving_date, pf_no, marital_status,
        blood_group, father_spouse_name, home_town, present_address,
        permanent_address, email_id, mobile_no, e_1, e_2, e_3, e_4,
        e_5, e_6, e_7, e_8, e_9, req.params.id
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false,
        message: 'Employee not found' 
      });
    }

    res.json({ 
      success: true,
      message: 'Employee updated successfully' 
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error updating employee',
      error: error.message
    });
  } finally {
    connection.release();
  }
});

// Delete employee
app.delete('/api/employee/:id', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [result] = await connection.query(
      'DELETE FROM employees WHERE id = ?', 
      [req.params.id]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false,
        message: 'Employee not found' 
      });
    }
    
    res.json({ 
      success: true,
      message: 'Employee deleted successfully' 
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error deleting employee',
      error: error.message
    });
  } finally {
    connection.release();
  }
});

// Get employees by category
app.get('/api/employees/category/:category', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM employees WHERE category = ? ORDER BY submission_date DESC',
      [req.params.category]
    );
    
    res.json({
      success: true,
      data: rows,
      count: rows.length
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error fetching employees by category'
    });
  } finally {
    connection.release();
  }
});

// Get employees by employment status
app.get('/api/employees/status/:status', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM employees WHERE employment_status = ? ORDER BY submission_date DESC',
      [req.params.status]
    );
    
    res.json({
      success: true,
      data: rows,
      count: rows.length
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error fetching employees by status'
    });
  } finally {
    connection.release();
  }
});

// Get employee statistics
app.get('/api/employees/stats', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [totalCount] = await connection.query(
      'SELECT COUNT(*) as total FROM employees'
    );
    
    const [categoryStats] = await connection.query(
      'SELECT category, COUNT(*) as count FROM employees GROUP BY category'
    );
    
    const [statusStats] = await connection.query(
      'SELECT employment_status, COUNT(*) as count FROM employees GROUP BY employment_status'
    );
    
    const [gradeStats] = await connection.query(
      'SELECT present_grade, COUNT(*) as count FROM employees GROUP BY present_grade ORDER BY count DESC'
    );

    res.json({
      success: true,
      stats: {
        total: totalCount[0].total,
        byCategory: categoryStats,
        byStatus: statusStats,
        byGrade: gradeStats
      }
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error fetching employee statistics'
    });
  } finally {
    connection.release();
  }
});

// ============================================
// API ENDPOINTS FOR TRAVEL PLANS
// ============================================

// Submit travel plan
app.post('/api/travel-plan/submit', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const { 
      name, 
      sailPNo, 
      dateOfTravel, 
      departureLocation, 
      departureTime,
      modeOfTravel,
      arrivalDate,
      arrivalTime
    } = req.body;
    
    // Validate required fields
    if (!name || !departureLocation || !departureTime || !arrivalDate || !arrivalTime) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required fields' 
      });
    }
    
    // Get client IP
    const ipAddress = req.ip || req.connection.remoteAddress;
    
    // Insert into database
    const [result] = await connection.query(
      `INSERT INTO travel_plans 
       (name, sail_p_no, date_of_travel, departure_location, 
        departure_time, mode_of_travel, arrival_date, arrival_time, ip_address) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        sailPNo || null,
        dateOfTravel || null,
        departureLocation,
        departureTime,
        modeOfTravel || null,
        arrivalDate,
        arrivalTime,
        ipAddress
      ]
    );
    
    res.json({ 
      success: true, 
      message: 'Travel plan submitted successfully',
      submissionId: result.insertId
    });
    
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error submitting travel plan',
      error: error.message 
    });
  } finally {
    connection.release();
  }
});

// Get all travel plan submissions
app.get('/api/travel-plan/submissions', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM travel_plans ORDER BY submission_date DESC'
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching travel plans' 
    });
  } finally {
    connection.release();
  }
});

// Get travel plan by ID
app.get('/api/travel-plan/submission/:id', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM travel_plans WHERE id = ?',
      [req.params.id]
    );
    
    if (rows.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Travel plan not found' 
      });
    }
    
    res.json({ success: true, data: rows[0] });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching travel plan' 
    });
  } finally {
    connection.release();
  }
});

// Update travel plan status
app.patch('/api/travel-plan/status/:id', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const { status, notes } = req.body;
    
    if (!['pending', 'verified', 'rejected'].includes(status)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid status value' 
      });
    }
    
    await connection.query(
      'UPDATE travel_plans SET status = ?, notes = ? WHERE id = ?',
      [status, notes || null, req.params.id]
    );
    
    res.json({ 
      success: true, 
      message: 'Status updated successfully' 
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error updating status' 
    });
  } finally {
    connection.release();
  }
});

// Delete travel plan
app.delete('/api/travel-plan/submission/:id', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [result] = await connection.query(
      'DELETE FROM travel_plans WHERE id = ?',
      [req.params.id]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Travel plan not found' 
      });
    }
    
    res.json({ 
      success: true, 
      message: 'Travel plan deleted successfully' 
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error deleting travel plan' 
    });
  } finally {
    connection.release();
  }
});

// Search travel plans by SAIL PNo
app.get('/api/travel-plan/search/:sailPNo', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM travel_plans WHERE sail_p_no LIKE ? ORDER BY submission_date DESC',
      [`%${req.params.sailPNo}%`]
    );
    
    res.json({ 
      success: true, 
      data: rows,
      count: rows.length 
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error searching travel plans' 
    });
  } finally {
    connection.release();
  }
});

// ============================================
// API ENDPOINTS FOR FEEDBACK FORM
// ============================================

app.post('/api/feedback/submit', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const { name, email, message } = req.body;
    
    if (!name || !email || !message) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required fields' 
      });
    }
    
    const [result] = await connection.query(
      'INSERT INTO feedback (name, email, message) VALUES (?, ?, ?)',
      [name, email, message]
    );
    
    res.json({ 
      success: true, 
      message: 'Feedback submitted successfully',
      feedbackId: result.insertId
    });
    
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error submitting feedback' 
    });
  } finally {
    connection.release();
  }
});

// Get all feedback
app.get('/api/feedback/submissions', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM feedback ORDER BY submission_date DESC'
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching feedback' 
    });
  } finally {
    connection.release();
  }
});

// ============================================
// API ENDPOINTS FOR CONTACT FORM
// ============================================


// ============================================
// API ENDPOINTS FOR REGISTRATION FORM
// ============================================



// ============================================
// LEGACY API ENDPOINTS (for backward compatibility)
// ============================================

// Keep old /api/submit endpoint working
app.post('/api/submit', documentUpload.fields([
  { name: 'aadharCard', maxCount: 1 },
  { name: 'panCard', maxCount: 1 },
  { name: 'bankPassbook', maxCount: 1 },
  { name: 'passportPhoto', maxCount: 1 }
]), async (req, res) => {
  // Redirect to new endpoint handler
  req.url = '/api/document-upload/submit';
  return app._router.handle(req, res);
});

// Keep old /api/submissions endpoint working
app.get('/api/submissions', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM submissions ORDER BY submission_date DESC'
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching submissions' 
    });
  } finally {
    connection.release();
  }
});

// Get submission by ID
app.get('/api/submissions/:id', async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    const [rows] = await connection.query(
      'SELECT * FROM submissions WHERE id = ?',
      [req.params.id]
    );
    
    if (rows.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Submission not found' 
      });
    }
    
    res.json({ success: true, data: rows[0] });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching submission' 
    });
  } finally {
    connection.release();
  }
});

// Search submissions
app.get('/api/search', async (req, res) => {
  const connection = await pool.getConnection();
  const { name, sailPNo } = req.query;
  
  try {
    let query = 'SELECT * FROM submissions WHERE 1=1';
    const params = [];
    
    if (name) {
      query += ' AND name LIKE ?';
      params.push(`%${name}%`);
    }
    
    if (sailPNo) {
      query += ' AND sail_p_no LIKE ?';
      params.push(`%${sailPNo}%`);
    }
    
    query += ' ORDER BY submission_date DESC';
    
    const [rows] = await connection.query(query, params);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error searching submissions' 
    });
  } finally {
    connection.release();
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date() });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n✅ Server running on http://localhost:${PORT}`);
  console.log(`\n📋 Available Pages:`);
  console.log(`   🏠 Landing Page: http://localhost:${PORT}`);
  console.log(`   📄 Document Upload: http://localhost:${PORT}/forms/document-upload`);
  console.log(`   📝 Employees Details: http://localhost:${PORT}/forms/employee-form`);
  console.log(`   ✈️ Travel Plans: http://localhost:${PORT}/forms/travel-form`);
  console.log(`   💬 Feedback Form: http://localhost:${PORT}/forms/feedback-form`);
  console.log(`   📧 Contact Form: http://localhost:${PORT}/forms/contact-form`);
  console.log(`   ✍️  Registration Form: http://localhost:${PORT}/forms/registration-form`);
  console.log(`   👨‍💼 Admin Dashboard: http://localhost:${PORT}/admin`);
  console.log(`\n🔗 API Endpoints:`);
  console.log(`   POST /api/document-upload/submit`);
  console.log(`   POST /api/employee`);
  console.log(`   POST /api/travel-plan/submit`);
  console.log(`   POST /api/feedback/submit`);
  console.log(`   POST /api/contact/submit`);
  console.log(`   POST /api/registration/submit`);
  console.log(`   GET  /api/health\n`);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await pool.end();
  process.exit(0);
});