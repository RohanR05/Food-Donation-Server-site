const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const Stripe = require("stripe");
const admin = require("firebase-admin");

require("dotenv").config();

const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(
  cors({
    origin: ["http://localhost:5173", "https://assignment-12-7f281.web.app"],
  })
); // Allow your frontend origin
const decodedKey = Buffer.from(process.env.FB_SERVICE_KEY, "base64").toString(
  "utf8"
);

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

const serviceAccount = JSON.parse(decodedKey);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.fxlcgfl.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // <--- THIS LINE WAS MISSING

    const db = client.db("assignment-12");
    const donationsCollection = db.collection("donations");
    const charityRequestsCollection = db.collection("charityRequests");
    const usersCollection = db.collection("users");
    const requestsCollection = db.collection("request");
    const reviewsCollection = db.collection("reviews");
    const favoritesCollection = db.collection("favorites");

    // const verifyToken = async (req, res, next) => {
    //   const authHeader = req.headers.authorization;
    //   if (!authHeader) {
    //     return res.status(401).send({ message: "unauthorized access" });
    //   }
    //   const token = authHeader.split(" ")[1];
    //   if (!token) {
    //     return res.status(401).send({ message: "unauthorized access" });
    //   }

    //   try {
    //     const decoded = await admin.auth().verifyIdToken(token);
    //     req.decoded = decoded;

    //     next();
    //   } catch (error) {
    //     return res.status(403).send({ message: "forbidden access" });
    //   }
    // };

    // const verifyAdmin = async (req, res, next) => {
    //   const email = req.decoded.email;
    //   const query = { email };
    //   const user = await usersCollection.findOne(query);
    //   if (!user || user.role !== "admin") {
    //     return res.status(403).send({ message: "forbidden access" });
    //   }
    //   next();
    // };

    // const verifyCharity = async (req, res, next) => {
    //   const email = req.decoded.email;
    //   const query = { email };
    //   const user = await usersCollection.findOne(query);
    //   if (!user || user.role !== "charity") {
    //     return res.status(403).send({ message: "forbidden access" });
    //   }
    //   next();
    // };

    // const verifyRestaurant = async (req, res, next) => {
    //   const email = req.decoded.email;
    //   const query = { email };
    //   const user = await usersCollection.findOne(query);
    //   if (!user || user.role !== "restaurant") {
    //     return res.status(403).send({ message: "forbidden access" });
    //   }
    //   next();
    // };

    app.get("/donations", async (req, res) => {
      const donation = await donationsCollection.find().toArray();
      res.send(donation);
    });

    app.post("/donations", async (req, res) => {
      try {
        const donation = req.body;
        const result = await donationsCollection.insertOne(donation);
        res.status(201).json(result);
      } catch (error) {
        res.status(500).json({ error: "Failed to save donation" });
      }
    });

    app.delete("/donations/:id", async (req, res) => {
      const id = req.params.id;
      if (!ObjectId.isValid(id)) {
        return res.status(400).json({ error: "Invalid donation ID" });
      }

      try {
        const result = await donationsCollection.deleteOne({
          _id: new ObjectId(id),
        });
        if (result.deletedCount === 1) {
          res.json({
            message: "Donation deleted successfully",
            deletedCount: 1,
          });
        } else {
          res.status(404).json({ error: "Donation not found" });
        }
      } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Internal Server Error" });
      }
    });

    // PATCH: Verify donation
    app.patch("/donations/verify/:id", async (req, res) => {
      const id = req.params.id;
      const result = await donationsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { status: "Verified" } }
      );
      res.send(result);
    });

    app.patch("/donations/feature/:id", async (req, res) => {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({ error: "Invalid donation ID" });
      }

      try {
        const result = await donationsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { isFeatured: true } }
        );

        if (result.modifiedCount > 0) {
          res.send({ message: "Donation marked as featured" });
        } else {
          res
            .status(404)
            .send({ error: "Donation not found or already featured" });
        }
      } catch (error) {
        console.error("Failed to feature donation:", error);
        res.status(500).send({ error: "Internal server error" });
      }
    });

    app.get("/donations/featured", async (req, res) => {
      try {
        const featured = await donationsCollection
          .find({ isFeatured: true, status: "Verified" })
          .toArray();
        res.send(featured);
      } catch (error) {
        console.error("Failed to load featured donations:", error);
        res.status(500).send({ error: "Failed to load" });
      }
    });

    // PATCH: Approve charity request and update user role
    app.patch("/charity-requests/approve/:id", async (req, res) => {
      const id = req.params.id;
      const { email } = req.body;

      try {
        if (!email) {
          return res
            .status(400)
            .send({ message: "Missing email in request body" });
        }

        const filter = { _id: new ObjectId(id) };

        const updateRequestResult = await charityRequestsCollection.updateOne(
          filter,
          { $set: { status: "approved" } }
        );

        const updateUserRoleResult = await usersCollection.updateOne(
          { email },
          { $set: { role: "charity" } }
        );

        const isSuccess =
          updateRequestResult.modifiedCount > 0 &&
          updateUserRoleResult.modifiedCount > 0;

        if (isSuccess) {
          res.send({ modifiedCount: 1 });
        } else {
          res
            .status(404)
            .send({ message: "Request or user not found or not updated" });
        }
      } catch (error) {
        console.error("Error approving charity request:", error);
        res.status(500).send({ message: "Internal server error" });
      }
    });

    // PATCH: Reject donation
    app.patch("/donations/reject/:id", async (req, res) => {
      const id = req.params.id;
      const result = await donationsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { status: "Rejected" } }
      );
      res.send(result);
    });

    app.patch("/donations/pickup/:id", async (req, res) => {
      const { id } = req.params;
      const result = await donationsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { status: "picked" } }
      );
      res.send(result);
    });

    app.get("/donations/verified", async (req, res) => {
      try {
        const verifiedDonations = await donationsCollection
          .find({ status: "Verified" }) // only verified ones
          .toArray();

        res.send(verifiedDonations);
      } catch (error) {
        console.error("Error fetching verified donations:", error);
        res.status(500).send({ error: "Failed to load verified donations" });
      }
    });
    // Get single donation by ID
    app.get("/donations/:id", async (req, res) => {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({ error: "Invalid donation ID" });
      }

      try {
        const donation = await donationsCollection.findOne({
          _id: new ObjectId(id),
        });

        if (!donation) {
          return res.status(404).send({ error: "Donation not found" });
        }

        res.send(donation);
      } catch (error) {
        console.error("Error fetching donation:", error);
        res.status(500).send({ error: "Internal server error" });
      }
    });

    // request donation
    // POST: Create a new donation request
    app.post("/donation-requests", async (req, res) => {
      const request = req.body;

      // Basic validation
      if (
        !request.donationId ||
        !request.donationTitle ||
        !request.restaurantName ||
        !request.charityName ||
        !request.charityEmail ||
        !request.requestDescription ||
        !request.pickupTime
      ) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      try {
        // Check if the same charity already requested this donation
        const existingRequest = await requestsCollection.findOne({
          donationId: request.donationId,
          charityEmail: request.charityEmail,
        });

        if (existingRequest) {
          return res.status(400).json({
            error: "You have already requested this donation.",
          });
        }

        // Set additional fields
        request.status = "Pending";
        request.requestDate = new Date();

        // Insert new request
        const result = await requestsCollection.insertOne(request);
        res.status(201).json({ insertedId: result.insertedId });
      } catch (error) {
        console.error("Failed to submit donation request:", error);
        res.status(500).json({ error: "Failed to submit donation request" });
      }
    });

    // GET donation requests by restaurant email
    app.get("/donation-requests", async (req, res) => {
      try {
        const requests = await requestsCollection
          .find({})
          .sort({ requestDate: -1 })
          .toArray();
        res.send(requests);
      } catch (error) {
        console.error("Failed to fetch donation requests:", error);
        res.status(500).send({ error: "Failed to load donation requests" });
      }
    });

    // DELETE: Remove a donation request
    app.delete("/donation-requests/:id", async (req, res) => {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({ error: "Invalid request ID" });
      }

      try {
        const result = await requestsCollection.deleteOne({
          _id: new ObjectId(id),
        });

        if (result.deletedCount === 1) {
          res.send({ message: "Request deleted successfully" });
        } else {
          res.status(404).send({ error: "Request not found" });
        }
      } catch (error) {
        console.error("Failed to delete request:", error);
        res.status(500).send({ error: "Internal server error" });
      }
    });

    app.patch("/donation-requests/assign/:id", async (req, res) => {
      const requestId = req.params.id;
      const { donationId, assignedTo, assignedType } = req.body;

      try {
        // Accept this request
        await requestsCollection.updateOne(
          { _id: new ObjectId(requestId) },
          { $set: { status: "Accepted" } }
        );

        // Reject others for this donation
        await requestsCollection.updateMany(
          {
            donationId,
            _id: { $ne: new ObjectId(requestId) },
            status: "Pending",
          },
          { $set: { status: "Rejected" } }
        );

        // Update main donation
        await donationsCollection.updateOne(
          { _id: new ObjectId(donationId) },
          {
            $set: {
              status: "Assigned",
              assignedTo,
              assignedType,
            },
          }
        );

        res.send({ message: "Request assigned successfully" });
      } catch (err) {
        console.error("Assignment error:", err);
        res.status(500).send({ error: "Failed to assign request" });
      }
    });

    // Accept a donation request and assign the donation to the charity
    app.patch("/donation-requests/accept/:id", async (req, res) => {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({ error: "Invalid request ID" });
      }

      try {
        // Find the request being accepted
        const acceptedRequest = await requestsCollection.findOne({
          _id: new ObjectId(id),
        });
        if (!acceptedRequest) {
          return res.status(404).send({ error: "Request not found" });
        }

        const donationId = acceptedRequest.donationId;
        const charityEmail = acceptedRequest.charityEmail;

        // 1. Set accepted request status to "Accepted"
        await requestsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { status: "Accepted" } }
        );

        // 2. Reject all other requests for the same donation
        await requestsCollection.updateMany(
          {
            donationId: donationId,
            _id: { $ne: new ObjectId(id) },
          },
          { $set: { status: "Rejected" } }
        );

        // 3. Update the donation document: assign to charity & change status to Accepted
        await donationsCollection.updateOne(
          { _id: new ObjectId(donationId) },
          {
            $set: {
              status: "Accepted",
              assignedTo: charityEmail,
              assignedType: "charity",
            },
          }
        );

        res.send({ message: "Request accepted and donation assigned." });
      } catch (error) {
        console.error(error);
        res.status(500).send({ error: "Failed to accept request." });
      }
    });

    // Reject a specific donation request
    app.patch("/donation-requests/reject/:id", async (req, res) => {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({ error: "Invalid request ID" });
      }

      try {
        const result = await requestsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { status: "Rejected" } }
        );

        if (result.matchedCount === 0) {
          return res.status(404).send({ error: "Request not found" });
        }

        res.send({ message: "Request rejected." });
      } catch (error) {
        console.error(error);
        res.status(500).send({ error: "Failed to reject request." });
      }
    });

    // GET: Get all donations assigned to a charity by email
    app.get("/my-pickups", async (req, res) => {
      const email = req.query.email;

      if (!email) {
        return res.status(400).send({ error: "Charity email is required" });
      }

      try {
        const pickups = await donationsCollection
          .find({
            assignedTo: email,
            assignedType: "charity",
            status: { $in: ["Accepted", "Picked"] },
          })
          .sort({ createdAt: -1 })
          .toArray();

        res.send(pickups);
      } catch (error) {
        console.error("Failed to load pickups:", error);
        res.status(500).send({ error: "Failed to fetch assigned donations" });
      }
    });

    // user
    app.post("/users", async (req, res) => {
      const user = req.body;
      const existing = await usersCollection.findOne({ email: user.email });

      if (existing) {
        return res.send({ message: "User already exists" });
      }

      user.role = "user"; // ✅ All new users get default role
      const result = await usersCollection.insertOne(user);
      res.send(result);
    });

    app.get("/users", async (req, res) => {
      try {
        const users = await usersCollection.find().toArray();
        res.send(users);
      } catch (err) {
        console.error("Failed to fetch users:", err);
        res.status(500).send({ error: "Internal Server Error" });
      }
    });

    app.get("/users/role/:email", async (req, res) => {
      const email = req.params.email;
      const user = await usersCollection.findOne({ email });

      if (!user) {
        return res.status(404).send({ error: "User not found" });
      }

      res.send({ role: user.role });
    });

    app.delete("/users/:id", async (req, res) => {
      const id = req.params.id;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({ error: "Invalid user ID" });
      }

      try {
        const result = await usersCollection.deleteOne({
          _id: new ObjectId(id),
        });
        if (result.deletedCount === 1) {
          res.send({ message: "User deleted", deletedCount: 1 });
        } else {
          res.status(404).send({ error: "User not found" });
        }
      } catch (error) {
        console.error("Delete error:", error);
        res.status(500).send({ error: "Internal server error" });
      }
    });

    // GET: Search user by email
    app.get("/users/search", async (req, res) => {
      const email = req.query.email;
      if (!email) return res.status(400).send({ error: "Email is required" });

      const user = await usersCollection.findOne({ email });
      if (!user) return res.status(404).send({ error: "User not found" });

      res.send(user);
    });

    // PATCH: Make Admin
    app.patch("/users/role/:id", async (req, res) => {
      const id = req.params.id;
      const { role } = req.body;

      if (!ObjectId.isValid(id)) {
        return res.status(400).json({ error: "Invalid user ID" });
      }

      try {
        const result = await usersCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { role } }
        );

        if (result.modifiedCount > 0) {
          res.send({ modifiedCount: result.modifiedCount });
        } else {
          res.status(404).send({ error: "User not found or role unchanged" });
        }
      } catch (error) {
        console.error("Role update error:", error);
        res.status(500).send({ error: "Internal server error" });
      }
    });
    // charity
    app.post("/charity-requests", async (req, res) => {
      const { email } = req.body;

      try {
        // Prevent duplicate requests by email
        const existing = await charityRequestsCollection.findOne({
          email,
          status: { $in: ["pending", "approved"] },
        });

        if (existing) {
          return res
            .status(400)
            .send({ error: "You already have a pending or approved request." });
        }

        const result = await charityRequestsCollection.insertOne({
          ...req.body,
          status: "pending",
        });

        res.status(201).send(result);
      } catch (error) {
        console.error("Failed to save charity request:", error);
        res.status(500).send({ error: "Failed to save charity request" });
      }
    });

    app.get("/charity-requests", async (req, res) => {
      const requests = await charityRequestsCollection.find().toArray();
      res.send(requests);
    });

    app.get("/charity-requests/pending", async (req, res) => {
      try {
        const pendingRequests = await charityRequestsCollection
          .find({ status: "pending" })
          .toArray();

        res.send(pendingRequests);
      } catch (error) {
        console.error("Failed to fetch pending charity requests:", error);
        res
          .status(500)
          .send({ error: "Failed to load pending charity requests" });
      }
    });

    app.patch("/charity-requests/approve/:id", async (req, res) => {
      const id = req.params.id;
      const email = req.body.email;

      const updateRequest = await charityRequestsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { status: "approved" } }
      );

      const updateUser = await usersCollection.updateOne(
        { email },
        { $set: { role: "charity" } }
      );

      res.send({ modifiedCount: updateRequest.modifiedCount });
    });

    app.patch("/charity-requests/reject/:id", async (req, res) => {
      const id = req.params.id;

      const result = await charityRequestsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { status: "rejected" } }
      );

      res.send(result);
    });

    // Add a review
    app.post("/reviews", async (req, res) => {
      const { donationId, reviewerName, reviewerEmail, description, rating } =
        req.body;

      if (
        !donationId ||
        !reviewerName ||
        !reviewerEmail ||
        !description ||
        rating == null
      ) {
        return res
          .status(400)
          .send({ error: "Missing required review fields" });
      }

      try {
        const review = {
          donationId: new ObjectId(donationId),
          reviewerName,
          reviewerEmail,
          description,
          rating: Number(rating),
          createdAt: new Date(),
        };

        const result = await reviewsCollection.insertOne(review);
        res.status(201).send({ insertedId: result.insertedId });
      } catch (error) {
        console.error("Failed to save review:", error);
        res.status(500).send({ error: "Failed to save review" });
      }
    });

    // Get reviews by donation ID
    app.get("/reviews/:donationId", async (req, res) => {
      const { donationId } = req.params;

      if (!ObjectId.isValid(donationId)) {
        return res.status(400).send({ error: "Invalid donation ID" });
      }

      try {
        const reviews = await reviewsCollection
          .find({ donationId: new ObjectId(donationId) })
          .sort({ createdAt: -1 })
          .toArray();

        res.send(reviews);
      } catch (error) {
        console.error("Failed to fetch reviews:", error);
        res.status(500).send({ error: "Failed to fetch reviews" });
      }
    });

    app.get("/my-reviews/:email", async (req, res) => {
      const { email } = req.params;

      try {
        const reviews = await reviewsCollection
          .find({ reviewerEmail: email })
          .sort({ createdAt: -1 })
          .toArray();

        res.send(reviews);
      } catch (error) {
        console.error("Failed to fetch user's reviews:", error);
        res.status(500).send({ error: "Failed to fetch reviews" });
      }
    });

    app.delete("/reviews/:id", async (req, res) => {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({ error: "Invalid review ID" });
      }

      try {
        const result = await reviewsCollection.deleteOne({
          _id: new ObjectId(id),
        });

        if (result.deletedCount === 1) {
          res.send({ message: "Review deleted successfully" });
        } else {
          res.status(404).send({ error: "Review not found" });
        }
      } catch (error) {
        console.error("Failed to delete review:", error);
        res.status(500).send({ error: "Internal server error" });
      }
    });

    // Assuming you have a favoritesCollection in your MongoDB client setup

    // POST: Add to favorites
    app.post("/favorites", async (req, res) => {
      const { donationId, email } = req.body;

      try {
        // Prevent duplicates
        const existing = await favoritesCollection.findOne({
          donationId,
          email,
        });
        if (existing) {
          return res.status(400).send({ error: "Already in favorites" });
        }

        const result = await favoritesCollection.insertOne({
          donationId,
          email,
          createdAt: new Date(),
        });

        res.status(201).send({ insertedId: result.insertedId });
      } catch (error) {
        console.error("Error saving favorite:", error);
        res.status(500).send({ error: "Failed to save favorite" });
      }
    });

    // GET: Get favorites by user email
    // GET: Get favorites by user email with donation info and favorite _id
    app.get("/favorites/:email", async (req, res) => {
      const email = req.params.email;

      try {
        // Find favorites for user
        const favorites = await favoritesCollection
          .find({ email })
          .sort({ createdAt: -1 })
          .toArray();

        const donationObjectIds = favorites.map(
          (f) => new ObjectId(f.donationId)
        );

        // Get donation details
        const donations = await donationsCollection
          .find({ _id: { $in: donationObjectIds } })
          .toArray();

        // Combine favorite and donation info
        const result = favorites.map((fav) => {
          const donation = donations.find(
            (d) => d._id.toString() === fav.donationId.toString()
          );
          return {
            favoriteId: fav._id.toString(), // favorite document _id for delete
            donationId: fav.donationId,
            email: fav.email,
            createdAt: fav.createdAt,
            ...donation, // spread donation fields: image, title, restaurant, status, etc.
          };
        });

        res.send(result);
      } catch (err) {
        console.error("Failed to load favorites:", err);
        res.status(500).send({ error: "Failed to load favorites" });
      }
    });

    // DELETE: Remove from favorites
    app.delete("/favorites/:id", async (req, res) => {
      const id = req.params.id;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({ error: "Invalid favorite ID" });
      }

      try {
        const result = await favoritesCollection.deleteOne({
          _id: new ObjectId(id),
        });

        if (result.deletedCount === 1) {
          res.send({ message: "Removed from favorites" });
        } else {
          res.status(404).send({ error: "Favorite not found" });
        }
      } catch (error) {
        console.error("Failed to delete favorite:", error);
        res.status(500).send({ error: "Failed to delete favorite" });
      }
    });

    app.delete("/favorites/:donationId/:email", async (req, res) => {
      const { donationId, email } = req.params;

      if (!ObjectId.isValid(donationId)) {
        return res.status(400).send({ error: "Invalid donation ID" });
      }

      try {
        const result = await favoritesCollection.deleteOne({
          donationId: donationId, // keep as string
          email,
        });

        if (result.deletedCount === 1) {
          res.send({ message: "Favorite removed successfully" });
        } else {
          res.status(404).send({ error: "Favorite not found" });
        }
      } catch (error) {
        console.error("Failed to delete favorite:", error);
        res.status(500).send({ error: "Internal server error" });
      }
    });

    // Create Stripe payment intent
    app.post("/create-payment-intent", async (req, res) => {
      const { amount } = req.body;
      try {
        const paymentIntent = await stripe.paymentIntents.create({
          amount, // amount in cents, e.g. 2500 for $25.00
          currency: "usd",
          payment_method_types: ["card"],
        });
        res.send({ clientSecret: paymentIntent.client_secret });
      } catch (error) {
        console.error(error);
        res.status(500).send({ error: "Payment Intent creation failed" });
      }
    });
    console.log("✅ Connected to MongoDB & routes are set up");
  } catch (err) {
    console.error("❌ MongoDB connection error:", err);
  }
}

run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("donation server is running");
});

app.listen(port, () => {
  console.log(`server is listening on port ${port}`);
});
