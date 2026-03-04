const express = require("express");
const https = require("https");
require("dotenv").config();

const app = express();
app.use(express.json());

/* ==============================
   HEALTH CHECK
============================== */

app.get("/", (req, res) => {
  res.send("MCUBE Zendesk Integration Running");
});

/* ==============================
   OUTBOUND CLICK TO CALL
============================== */

app.post("/outbound-call", (req, res) => {

  const { exenumber, custnumber } = req.body;

  const payload = JSON.stringify({
    HTTP_AUTHORIZATION: process.env.MCUBE_JWT,
    exenumber,
    custnumber,
    refurl: "1",
    refid: "1"
  });

  const options = {
    hostname: "api.mcube.com",
    path: "/Restmcube-api/outbound-calls",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(payload)
    }
  };

  const request = https.request(options, (response) => {

    let data = "";

    response.on("data", chunk => data += chunk);

    response.on("end", () => {
      console.log("MCUBE RESPONSE:", data);
      res.status(response.statusCode).send(data);
    });

  });

  request.on("error", error => {
    console.error("MCUBE ERROR:", error);
    res.status(500).send("Call failed");
  });

  request.write(payload);
  request.end();

});


/* ==============================
   MCUBE WEBHOOK → ZENDESK TICKET
============================== */

app.post("/mcube-webhook", (req, res) => {

  console.log("MCUBE WEBHOOK RECEIVED:", req.body);

  const {
    SourceNumber,
    DestinationNumber,
    DisplayNumber,
    Status,
    StartTime,
    CallDuration,
    ResourceURL,
    CallSessionId,
    Direction
  } = req.body;

  const auth = Buffer.from(
    `${process.env.ZENDESK_EMAIL}/token:${process.env.ZENDESK_API_TOKEN}`
  ).toString("base64");


  const ticketPayload = JSON.stringify({
    ticket: {

      subject: `MCUBE ${Direction} Call - ${DestinationNumber}`,

      comment: {
        body:
`MCUBE Call Log

Call Session ID: ${CallSessionId}

Direction: ${Direction}
Status: ${Status}

Agent Number: ${SourceNumber}
Customer Number: ${DestinationNumber}
Display Number: ${DisplayNumber}

Start Time: ${StartTime}
Call Duration: ${CallDuration} seconds

Recording:
${ResourceURL}`
      },

      priority: "normal",

      assignee_id: 25872243660828,

      custom_fields: [

        {
          id: 25808519183260,
          value: CallSessionId
        },

        {
          id: 25808519797916,
          value: Direction
        },

        {
          id: 25810144227868,
          value: CallDuration
        },

        {
          id: 25810155752092,
          value: SourceNumber
        },

        {
          id: 25810163748124,
          value: Status
        }

      ]

    }
  });


  const options = {

    hostname: `${process.env.ZENDESK_SUBDOMAIN}.zendesk.com`,
    path: "/api/v2/tickets.json",
    method: "POST",

    headers: {
      "Content-Type": "application/json",
      "Authorization": `Basic ${auth}`,
      "Content-Length": Buffer.byteLength(ticketPayload)
    }

  };


  const request = https.request(options, response => {

    let data = "";

    response.on("data", chunk => data += chunk);

    response.on("end", () => {

      console.log("ZENDESK RESPONSE:", data);

      res.status(response.statusCode).send(data);

    });

  });


  request.on("error", error => {

    console.error("Zendesk Error:", error);

    res.status(500).send("Zendesk ticket creation failed");

  });


  request.write(ticketPayload);
  request.end();

});


/* ==============================
   SERVER START
============================== */

app.listen(3000, () => {

  console.log("Server running on port 3000");

});