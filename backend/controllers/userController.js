// userController.js
import validator from 'validator';
import bcrypt from 'bcrypt';
import userModel from '../models/userModel.js';
import jwt from 'jsonwebtoken';
import { v2 as cloudinary } from 'cloudinary';
import doctorModel from '../models/doctorModel.js';
import appointmentModel from '../models/appointmentModel.js';

/// API to register user
const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !password || !email) {
      return res.status(400).json({ success: false, message: 'Missing details' });
    }

    if (!validator.isEmail(email)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Enter a stronger password (min 8 chars)' });
    }

    const existing = await userModel.findOne({ email });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const userData = { name, email, password: hashedPassword };
    const newUser = new userModel(userData);
    const user = await newUser.save();

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET);

    res.status(201).json({ success: true, token });
  } catch (error) {
    console.error('registerUser error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API for user login
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Missing email or password' });
    }

    const user = await userModel.findOne({ email });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User does not exist' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET);
    res.json({ success: true, token });
  } catch (error) {
    console.error('loginUser error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API to get user profile data
const getProfile = async (req, res) => {
  try {
    // Prefer authenticated user id from middleware
    const userId = req.userId || req.body.userId;
    if (!userId) return res.status(400).json({ success: false, message: 'userId missing' });

    const userData = await userModel.findById(userId).select('-password');
    if (!userData) return res.status(404).json({ success: false, message: 'User not found' });

    res.json({ success: true, userData });
  } catch (error) {
    console.error('getProfile error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API to update user profile
const updateProfile = async (req, res) => {
  try {
    // Prefer authenticated user id from middleware
    const userId = req.userId || req.body.userId;
    if (!userId) return res.status(400).json({ success: false, message: 'userId missing' });

    const { name, phone, address, dob, gender } = req.body;
    const imageFile = req.file;

    if (!name || !phone || !dob || !gender) {
      return res.status(400).json({ success: false, message: 'Data missing' });
    }

    const addressObj = address ? JSON.parse(address) : undefined;

    await userModel.findByIdAndUpdate(userId, { name, phone, address: addressObj, dob, gender });

    if (imageFile) {
      const imageUpload = await cloudinary.uploader.upload(imageFile.path, { resource_type: 'image' });
      const imageURL = imageUpload.secure_url;
      await userModel.findByIdAndUpdate(userId, { image: imageURL });
    }

    res.json({ success: true, message: 'Profile updated' });
  } catch (error) {
    console.error('updateProfile error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API to book appointment
// API to book appointment
const bookAppointment = async (req, res) => {
  try {
    const userId = req.userId || req.body.userId;
    const { docId, slotDate, slotTime } = req.body;

    if (!userId || !docId || !slotDate || !slotTime) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }

    const doc = await doctorModel.findById(docId).select('-password');
    if (!doc) return res.status(404).json({ success: false, message: 'Doctor not found' });
    if (!doc.available) return res.status(400).json({ success: false, message: 'Doctor not available' });

    const slots_booked = doc.slots_booked ? { ...doc.slots_booked } : {};
    if (!slots_booked[slotDate]) {
      slots_booked[slotDate] = [slotTime];
    } else {
      if (slots_booked[slotDate].includes(slotTime)) {
        return res.status(409).json({ success: false, message: 'Slot not available' });
      }
      slots_booked[slotDate].push(slotTime);
    }

    const userDoc = await userModel.findById(userId).select('-password');
    if (!userDoc) return res.status(404).json({ success: false, message: 'User not found' });

    const appointmentData = {
      userId,
      docId,
      userData: userDoc.toObject(),
      docData: {
        _id: doc._id,
        name: doc.name,
        image: doc.image,
        specialization: doc.specialization,
        experience: doc.experience,
        fees: doc.fees,
      },
      amount: doc.fees || 0,
      slotTime,
      slotDate,
      date: Date.now()
    };

    await new appointmentModel(appointmentData).save();
    await doctorModel.findByIdAndUpdate(docId, { slots_booked });

    res.status(201).json({ success: true, message: 'Appointment booked' });
  } catch (error) {
    console.error('bookAppointment error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// API to get user appointments for frontend my-appointments page
const listAppointment = async (req, res) => {
  try {
    const userId = req.userId || req.body.userId;
    if (!userId) return res.status(400).json({ success: false, message: 'userId missing' });

    const appointments = await appointmentModel
      .find({ userId })
      .sort({ date: -1 })
      .populate('docId', 'name image specialization experience fees');

    const formatted = appointments.map(app => {
      const base = app.toObject();
      // Always use snapshot docData first, then fallback to populated docId
      base.docData = base.docData || base.docId || null;
      return base;
    });

    res.json({ success: true, appointments: formatted });
  } catch (error) {
    console.error('listAppointment error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};





//API to cancel appointment
const cancelAppointment = async (req, res) => {
    try {

        const { userId,appointmentId } = req.body
       

        const appointmentData = await appointmentModel.findById(appointmentId)

        // verify appointment user
        if (appointmentData.userId !== userId) {
            return res.json({ success: false, message: 'Unauthorized action' })
        }

        await appointmentModel.findByIdAndUpdate(appointmentId, { cancelled: true })

        // releasing doctor slot
        const { docId, slotDate, slotTime } = appointmentData

        const doctorData = await doctorModel.findById(docId)

        let slots_booked = doctorData.slots_booked

        slots_booked[slotDate] = slots_booked[slotDate].filter(e => e !== slotTime)

        await doctorModel.findByIdAndUpdate(docId, { slots_booked })

        res.json({ success: true, message: 'Appointment Cancelled' })

    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}
// API to make payment of appointment using razorpay



export { registerUser, loginUser, getProfile, updateProfile, bookAppointment, listAppointment, cancelAppointment }