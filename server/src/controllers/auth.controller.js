const User = require("../models/user.model");
const { validationResult } = require("express-validator");
const { cookieOptions } = require("../utils/authCookie");

function publicUser(user) {
    return {
        id: user._id,
        username: user.username,
        email: user.email,
        rating: user.rating,
        role: user.role,
    };
}

exports.register = async (req, res) => {

    try {

        const errors = validationResult(req);

        if (!errors.isEmpty()) {

            return res.status(400).json({
                errors: errors.array()
            });

        }

        const { username, email, password } = req.body;

        const existingUser = await User.findOne({
            $or: [
                { email },
                { username }
            ]
        });

        if (existingUser) {

            return res.status(409).json({
                message: "User already exists"
            });

        }

        const user = await User.create({
            username,
            email,
            password
        });

        const token = user.generateToken();
        res.cookie("token", token, cookieOptions());

        res.status(201).json({

            message: "User Registered Successfully",

            user: publicUser(user)

        });

    }

    catch (error) {

        res.status(500).json({
            message: error.message
        });

    }
};

exports.login = async (req, res) => {

    try {

        const { email, password } = req.body;

        const user = await User.findOne({ email });

        if (!user) {

            return res.status(401).json({
                message: "Invalid Credentials"
            });

        }

        const isMatch = await user.comparePassword(password);

        if (!isMatch) {

            return res.status(401).json({
                message: "Invalid Credentials"
            });

        }

        const token = user.generateToken();
        res.cookie("token", token, cookieOptions());

        res.json({

            message: "Login Successful",

            user: publicUser(user)

        });

    }

    catch (error) {

        res.status(500).json({
            message: error.message
        });

    }

};

// GET /api/auth/me — the client's single source of truth for "am I logged in,
// and as whom." req.user is populated by the auth middleware from the
// httpOnly cookie, so there's nothing else to verify here.
exports.me = async (req, res) => {
    res.json({
        user: publicUser(req.user)
    });
};

exports.logout = async (req, res) => {
    res.clearCookie("token", cookieOptions());
    res.json({ message: "Logged out" });
};
