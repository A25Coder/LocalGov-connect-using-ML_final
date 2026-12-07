import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import expressAsyncHandler from 'express-async-handler';
import { prisma } from './prismaClient.js';

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'change-in-production';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const ML_API_URL = process.env.ML_API_URL || 'http://127.0.0.1:8000';
const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE || '5242880', 10);

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOAD_DIR));

const generateToken = (user) => {
  return jwt.sign(
    { userId: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

const authenticateToken = expressAsyncHandler(async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
});

const requireAdmin = expressAsyncHandler(async (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${file.originalname}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  },
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// =============================================================================
// Auth Routes
// =============================================================================

app.post('/api/auth/signup', expressAsyncHandler(async (req, res) => {
  const { fullName, email, password } = req.body;
  if (!email || !password || !fullName) {
    return res.status(400).json({ error: 'Full name, email, and password are required' });
  }
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    return res.status(409).json({ error: 'User already exists with this email' });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      email,
      password_hash: passwordHash,
      full_name: fullName,
      role: 'citizen',
      email_verified: false,
    },
  });
  const token = generateToken(user);
  res.status(201).json({
    message: 'Account created successfully',
    token,
    user: {
      id: user.id, email: user.email, full_name: user.full_name,
      role: user.role, avatar_url: user.avatar_url,
    },
  });
}));

app.post('/api/auth/login', expressAsyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const isValid = await bcrypt.compare(password, user.password_hash);
  if (!isValid) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const token = generateToken(user);
  res.json({
    message: 'Login successful',
    token,
    user: {
      id: user.id, email: user.email, full_name: user.full_name,
      role: user.role, avatar_url: user.avatar_url,
    },
  });
}));

app.get('/api/auth/me', authenticateToken, expressAsyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    select: { id: true, email: true, full_name: true, avatar_url: true, role: true, email_verified: true, created_at: true },
  });
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
}));

app.patch('/api/auth/profile', authenticateToken, expressAsyncHandler(async (req, res) => {
  const { full_name, avatar_url } = req.body;
  const user = await prisma.user.update({
    where: { id: req.user.userId },
    data: { ...(full_name !== undefined && { full_name }), ...(avatar_url !== undefined && { avatar_url }) },
    select: { id: true, email: true, full_name: true, avatar_url: true, role: true },
  });
  res.json({ message: 'Profile updated', user });
}));

app.post('/api/auth/avatar', authenticateToken, upload.single('avatar'), expressAsyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'An image file is required' });
  const avatar_url = `${req.protocol}://${req.get('host')}/uploads/${encodeURIComponent(req.file.filename)}`;
  const user = await prisma.user.update({
    where: { id: req.user.userId },
    data: { avatar_url },
    select: { id: true, email: true, full_name: true, avatar_url: true, role: true },
  });
  res.json({ message: 'Avatar updated', user });
}));

app.post('/api/auth/change-password', authenticateToken, expressAsyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current password and new password are required' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
  if (!user) return res.status(404).json({ error: 'User not found' });
  const isValid = await bcrypt.compare(currentPassword, user.password_hash);
  if (!isValid) return res.status(401).json({ error: 'Current password is incorrect' });
  const newHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({ where: { id: req.user.userId }, data: { password_hash: newHash } });
  res.json({ message: 'Password updated successfully' });
}));

// =============================================================================
// Department Routes
// =============================================================================

app.get('/api/departments', expressAsyncHandler(async (req, res) => {
  const departments = await prisma.department.findMany({ orderBy: { name: 'asc' } });
  res.json({ departments });
}));

app.get('/api/departments/:id', expressAsyncHandler(async (req, res) => {
  const department = await prisma.department.findUnique({
    where: { id: req.params.id },
    include: { _count: { select: { issues: true } } },
  });
  if (!department) return res.status(404).json({ error: 'Department not found' });
  res.json({ department });
}));

// =============================================================================
// Issue Routes
// =============================================================================

app.get('/api/issues', authenticateToken, expressAsyncHandler(async (req, res) => {
  const {
    page = 1, limit = 20, status, category, severity,
    departmentId, userId, sortBy = 'created_at', sortOrder = 'desc',
  } = req.query;

  const where = {};
  if (userId) {
    where.user_id = req.user.role === 'admin' ? userId : req.user.userId;
  }
  if (status) where.status = status;
  if (category) where.category = category;
  if (severity) where.severity = severity;
  if (departmentId) where.department_id = departmentId;

  const [issues, total] = await Promise.all([
    prisma.issue.findMany({
      where,
      include: {
        department: { select: { id: true, name: true } },
        user: { select: { id: true, full_name: true, avatar_url: true } },
        _count: { select: { likes: true, comments: true } },
      },
      orderBy: { [sortBy]: sortOrder },
      skip: (parseInt(page) - 1) * parseInt(limit),
      take: parseInt(limit),
    }),
    prisma.issue.count({ where }),
  ]);

  res.json({
    issues,
    pagination: {
      page: parseInt(page), limit: parseInt(limit), total,
      totalPages: Math.ceil(total / parseInt(limit)),
    },
  });
}));

app.get('/api/issues/:id', authenticateToken, expressAsyncHandler(async (req, res) => {
  const issue = await prisma.issue.findUnique({
    where: { id: req.params.id },
    include: {
      department: { select: { id: true, name: true } },
      user: { select: { id: true, full_name: true, avatar_url: true } },
      likes: { include: { user: { select: { id: true, full_name: true } } } },
      comments: {
        include: { user: { select: { id: true, full_name: true, avatar_url: true } } },
        orderBy: { created_at: 'asc' },
      },
    },
  });
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  res.json({ issue });
}));

app.post('/api/issues', authenticateToken, upload.single('image'), expressAsyncHandler(async (req, res) => {
  const { title, description, location, category, severity, departmentId } = req.body;
  if (!title || !description || !location || !category || !severity || !departmentId) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  const department = await prisma.department.findUnique({ where: { id: departmentId } });
  if (!department) return res.status(400).json({ error: 'Invalid department' });
  const user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    select: { id: true, full_name: true, avatar_url: true },
  });
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
  const issue = await prisma.issue.create({
    data: {
      title, description, location, category, severity, image_url: imageUrl,
      user_id: req.user.userId,
      user_full_name: user?.full_name || 'Anonymous',
      user_avatar_url: user?.avatar_url || null,
      department_id: departmentId,
      status: 'Pending',
    },
    include: { department: { select: { id: true, name: true } } },
  });
  res.status(201).json({ message: 'Issue created successfully', issue });
}));

app.patch('/api/issues/:id/status', authenticateToken, requireAdmin, expressAsyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!status || !['Pending', 'In Progress', 'Resolved', 'Rejected'].includes(status)) {
    return res.status(400).json({ error: 'Valid status is required' });
  }
  const issue = await prisma.issue.update({
    where: { id: req.params.id },
    data: { status },
    include: {
      department: { select: { id: true, name: true } },
      user: { select: { id: true, full_name: true, email: true } },
    },
  });
  res.json({ message: 'Status updated', issue });
}));

app.delete('/api/issues/:id', authenticateToken, expressAsyncHandler(async (req, res) => {
  const issue = await prisma.issue.findUnique({ where: { id: req.params.id } });
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  if (req.user.role !== 'admin' && issue.user_id !== req.user.userId) {
    return res.status(403).json({ error: 'Access denied' });
  }
  if (issue.image_url) {
    const imagePath = path.join(UPLOAD_DIR, path.basename(issue.image_url));
    if (fs.existsSync(imagePath)) fs.unlinkSync(imagePath);
  }
  await prisma.issue.delete({ where: { id: req.params.id } });
  res.json({ message: 'Issue deleted successfully' });
}));

// =============================================================================
// Issue Like Routes
// =============================================================================

app.post('/api/issues/:id/like', authenticateToken, expressAsyncHandler(async (req, res) => {
  const issueId = req.params.id;
  const userId = req.user.userId;
  const issue = await prisma.issue.findUnique({ where: { id: issueId } });
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  const existingLike = await prisma.issueLike.findUnique({
    where: { issue_id_user_id: { issue_id: issueId, user_id: userId } },
  });
  if (existingLike) {
    await prisma.issueLike.delete({ where: { issue_id_user_id: { issue_id: issueId, user_id: userId } } });
    res.json({ liked: false, message: 'Issue unliked' });
  } else {
    await prisma.issueLike.create({ data: { issue_id: issueId, user_id: userId } });
    res.json({ liked: true, message: 'Issue liked' });
  }
}));

app.get('/api/issues/:id/likes', authenticateToken, expressAsyncHandler(async (req, res) => {
  const issueId = req.params.id;
  const userId = req.user.userId;
  const likeCount = await prisma.issueLike.count({ where: { issue_id: issueId } });
  const userLiked = await prisma.issueLike.findUnique({
    where: { issue_id_user_id: { issue_id: issueId, user_id: userId } },
  });
  res.json({ likeCount, userLiked: !!userLiked });
}));

// =============================================================================
// Comment Routes
// =============================================================================

app.get('/api/issues/:id/comments', authenticateToken, expressAsyncHandler(async (req, res) => {
  const comments = await prisma.comment.findMany({
    where: { issue_id: req.params.id },
    include: { user: { select: { id: true, full_name: true, avatar_url: true } } },
    orderBy: { created_at: 'asc' },
  });
  res.json({ comments });
}));

app.post('/api/issues/:id/comments', authenticateToken, expressAsyncHandler(async (req, res) => {
  const { content } = req.body;
  if (!content || !content.trim()) return res.status(400).json({ error: 'Comment content is required' });
  const issue = await prisma.issue.findUnique({ where: { id: req.params.id } });
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  const user = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { full_name: true, avatar_url: true } });
  const comment = await prisma.comment.create({
    data: {
      content, issue_id: req.params.id, user_id: req.user.userId,
      user_full_name: user?.full_name || 'Anonymous',
      user_avatar_url: user?.avatar_url || null,
    },
    include: { user: { select: { id: true, full_name: true, avatar_url: true } } },
  });
  res.status(201).json({ message: 'Comment added', comment });
}));

// =============================================================================
// Notification Routes
// =============================================================================

app.get('/api/notifications', authenticateToken, expressAsyncHandler(async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { user_id: req.user.userId },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
  res.json({ notifications });
}));

app.patch('/api/notifications/:id/read', authenticateToken, expressAsyncHandler(async (req, res) => {
  await prisma.notification.update({ where: { id: req.params.id }, data: { read: true } });
  res.json({ message: 'Notification marked as read' });
}));

// =============================================================================
// Analytics Routes
// =============================================================================

app.get('/api/analytics', authenticateToken, requireAdmin, expressAsyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  const where = {};
  if (startDate) where.created_at = { gte: new Date(startDate) };
  if (endDate) {
    where.created_at = where.created_at
      ? { ...where.created_at, lte: new Date(endDate) }
      : { lte: new Date(endDate) };
  }
  const [issues, departments] = await Promise.all([
    prisma.issue.findMany({ where }),
    prisma.department.findMany(),
  ]);
  const total = issues.length;
  const pending = issues.filter(i => i.status === 'Pending').length;
  const resolved = issues.filter(i => i.status === 'Resolved').length;
  const statusCounts = issues.reduce((acc, i) => { acc[i.status] = (acc[i.status] || 0) + 1; return acc; }, {});
  const deptMap = {};
  departments.forEach(d => { deptMap[d.id] = { name: d.name, count: 0 }; });
  issues.forEach(i => { if (i.department_id && deptMap[i.department_id]) deptMap[i.department_id].count += 1; });
  res.json({
    stats: { total, pending, resolved },
    statusData: Object.keys(statusCounts).map(key => ({ name: key, value: statusCounts[key] })),
    departmentData: Object.values(deptMap),
  });
}));

// =============================================================================
// ML Classification Proxy
// =============================================================================

app.post('/api/ml/predict-issue', authenticateToken, expressAsyncHandler(async (req, res) => {
  const { text, image_url } = req.body;
  try {
    const response = await fetch(`${ML_API_URL}/predict-issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, image_url }),
    });
    const result = await response.json();
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'ML service unavailable', details: error.message });
  }
}));

// =============================================================================
// Start Server
// =============================================================================

app.listen(PORT, () => {
  console.log(`🚀 LocalGov Connect Backend running on port ${PORT}`);
  console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔗 Frontend URL: ${FRONTEND_URL}`);
  console.log(`🤖 ML API URL: ${ML_API_URL}`);
});

process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully...');
  await prisma.$disconnect();
  process.exit(0);
});