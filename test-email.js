const { verifyEmail, sendEmail } = require("./mailer");

async function testEmail() {

  try {

    await verifyEmail();

    await sendEmail(
      process.env.ADMIN_EMAIL,
      "StockFlow - Email Integration Successful",
      `
      <div style="font-family:Arial; padding:20px;">

        <h1 style="color:#087f79;">
          StockFlow
        </h1>

        <h2>Email Integration Successful!</h2>

        <p>Dear Admin,</p>

        <p>
          Your StockFlow Inventory Management System
          is now connected to Gmail SMTP.
        </p>

        <p>
          You can receive automatic stock alerts,
          invoices and payment reminders once
          those features are connected.
        </p>

        <hr>

        <p style="color:gray;">
          StockFlow - Inventory Management System
        </p>

      </div>
      `
    );

    console.log("Test completed successfully!");

  } catch (error) {

    console.error("Email failed:", error.message);

    process.exitCode = 1;

  }
}

testEmail();
