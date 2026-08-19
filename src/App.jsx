import { useEffect, useState } from "react";
import { ethers } from "ethers";
import "./index.css";

const CONTRACT_ADDRESS =
  "0x18b63A71952914f13fc692Fced1572538BB54A89";

const SEPOLIA_CHAIN_ID = "0xaa36a7";

const ABI = [
  {
    inputs: [
      { internalType: "string", name: "_certificateId", type: "string" },
      { internalType: "bytes32", name: "_certificateHash", type: "bytes32" },
      { internalType: "string", name: "_studentName", type: "string" },
      { internalType: "string", name: "_courseName", type: "string" },
      { internalType: "string", name: "_instituteName", type: "string" }
    ],
    name: "issueCertificate",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      { internalType: "string", name: "_certificateId", type: "string" }
    ],
    name: "revokeCertificate",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      { internalType: "string", name: "_certificateId", type: "string" }
    ],
    name: "verifyCertificate",
    outputs: [
      { internalType: "string", name: "certificateId", type: "string" },
      { internalType: "bytes32", name: "certificateHash", type: "bytes32" },
      { internalType: "string", name: "studentName", type: "string" },
      { internalType: "string", name: "courseName", type: "string" },
      { internalType: "string", name: "instituteName", type: "string" },
      { internalType: "uint256", name: "issueDate", type: "uint256" },
      { internalType: "bool", name: "revoked", type: "bool" },
      { internalType: "address", name: "issuer", type: "address" }
    ],
    stateMutability: "view",
    type: "function"
  }
];

function App() {
  const [account, setAccount] = useState("");
  const [network, setNetwork] = useState(false);
  const [loading, setLoading] = useState(false);

  const [verifyId, setVerifyId] = useState("");
  const [certificate, setCertificate] = useState(null);
  const [verifyError, setVerifyError] = useState("");

  const [form, setForm] = useState({
    certificateId: "",
    studentName: "",
    courseName: "",
    instituteName: ""
  });

  const [generatedHash, setGeneratedHash] = useState("");
  const [issueMessage, setIssueMessage] = useState("");
  const [revokeId, setRevokeId] = useState("");
  const [revokeMessage, setRevokeMessage] = useState("");

  useEffect(() => {
    connectWallet();

    if (window.ethereum) {
      window.ethereum.on("accountsChanged", connectWallet);
      window.ethereum.on("chainChanged", connectWallet);
    }

    return () => {
      if (window.ethereum) {
        window.ethereum.removeListener("accountsChanged", connectWallet);
        window.ethereum.removeListener("chainChanged", connectWallet);
      }
    };
  }, []);

  async function connectWallet() {
    if (!window.ethereum) return;

    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await provider.send("eth_accounts", []);

      if (!accounts.length) {
        setAccount("");
        return;
      }

      const networkData = await provider.getNetwork();

      setAccount(accounts[0]);
      setNetwork(networkData.chainId === 11155111n);
    } catch (error) {
      console.error("Wallet connection error:", error);
    }
  }

  async function connectWalletManually() {
    if (!window.ethereum) {
      alert("MetaMask is not installed.");
      return;
    }

    try {
      await window.ethereum.request({
        method: "eth_requestAccounts"
      });

      await switchToSepolia();
      await connectWallet();
    } catch (error) {
      console.error(error);
    }
  }

  async function switchToSepolia() {
    if (!window.ethereum) return;

    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: SEPOLIA_CHAIN_ID }]
      });
    } catch (error) {
      if (error.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: SEPOLIA_CHAIN_ID,
              chainName: "Sepolia",
              nativeCurrency: {
                name: "Sepolia Ether",
                symbol: "ETH",
                decimals: 18
              },
              rpcUrls: ["https://ethereum-sepolia.publicnode.com"],
              blockExplorerUrls: [
                "https://sepolia.etherscan.io"
              ]
            }
          ]
        });
      } else {
        throw error;
      }
    }
  }

  function updateForm(e) {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  }

  function generateCertificateHash() {
    const {
      certificateId,
      studentName,
      courseName,
      instituteName
    } = form;

    if (
      !certificateId ||
      !studentName ||
      !courseName ||
      !instituteName
    ) {
      setIssueMessage("Please complete all certificate fields first.");
      return;
    }

    const data = JSON.stringify({
      certificateId,
      studentName,
      courseName,
      instituteName
    });

    const hash = ethers.keccak256(
      ethers.toUtf8Bytes(data)
    );

    setGeneratedHash(hash);
    setIssueMessage("");
  }

  async function getContract() {
    if (!window.ethereum) {
      throw new Error("MetaMask is not installed.");
    }

    const provider = new ethers.BrowserProvider(window.ethereum);

    const networkData = await provider.getNetwork();

    if (networkData.chainId !== 11155111n) {
      await switchToSepolia();
      throw new Error(
        "Please switch MetaMask to Sepolia and try again."
      );
    }

    const signer = await provider.getSigner();

    return new ethers.Contract(
      CONTRACT_ADDRESS,
      ABI,
      signer
    );
  }

  async function issueCertificate() {
    setIssueMessage("");
    setLoading(true);

    try {
      if (!generatedHash) {
        generateCertificateHash();

        setLoading(false);
        return;
      }

      const contract = await getContract();

      const tx = await contract.issueCertificate(
        form.certificateId,
        generatedHash,
        form.studentName,
        form.courseName,
        form.instituteName
      );

      setIssueMessage(
        "Transaction submitted. Waiting for blockchain confirmation..."
      );

      await tx.wait();

      setIssueMessage(
        "Certificate successfully issued on Ethereum Sepolia."
      );

      setVerifyId(form.certificateId);
      setRevokeId(form.certificateId);
    } catch (error) {
      console.error("Issue error:", error);

      if (error.code === "ACTION_REJECTED") {
        setIssueMessage("Transaction was rejected in MetaMask.");
      } else {
        setIssueMessage(
          error.reason ||
            error.shortMessage ||
            "Certificate issuance failed."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function verifyCertificate() {
    setCertificate(null);
    setVerifyError("");

    if (!verifyId.trim()) {
      setVerifyError("Please enter a certificate ID.");
      return;
    }

    setLoading(true);

    try {
      const provider = new ethers.BrowserProvider(
        window.ethereum
      );

      const networkData = await provider.getNetwork();

      if (networkData.chainId !== 11155111n) {
        await switchToSepolia();
        throw new Error(
          "Please switch MetaMask to Sepolia."
        );
      }

      const contract = new ethers.Contract(
        CONTRACT_ADDRESS,
        ABI,
        provider
      );

      const result = await contract.verifyCertificate(
        verifyId.trim()
      );

      setCertificate({
        certificateId: result[0],
        certificateHash: result[1],
        studentName: result[2],
        courseName: result[3],
        instituteName: result[4],
        issueDate: new Date(
          Number(result[5]) * 1000
        ).toLocaleDateString(),
        revoked: result[6],
        issuer: result[7]
      });
    } catch (error) {
      console.error("Verification error:", error);

      if (
        error.code === "BAD_DATA" ||
        error.data === "0x"
      ) {
        setVerifyError(
          "Certificate not found on the blockchain."
        );
      } else {
        setVerifyError(
          error.reason ||
            error.shortMessage ||
            "Verification failed."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function revokeCertificate() {
    setRevokeMessage("");

    if (!revokeId.trim()) {
      setRevokeMessage("Enter a certificate ID first.");
      return;
    }

    setLoading(true);

    try {
      const contract = await getContract();

      const tx = await contract.revokeCertificate(
        revokeId.trim()
      );

      setRevokeMessage(
        "Revocation transaction submitted..."
      );

      await tx.wait();

      setRevokeMessage(
        "Certificate successfully revoked."
      );
    } catch (error) {
      console.error("Revoke error:", error);

      if (error.code === "ACTION_REJECTED") {
        setRevokeMessage(
          "Transaction rejected in MetaMask."
        );
      } else {
        setRevokeMessage(
          error.reason ||
            error.shortMessage ||
            "Revocation failed."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">

      <nav className="navbar">
        <div className="brand">
          <div className="brand-icon">C</div>

          <div>
            <h2>CertiChain</h2>
            <span>Blockchain Certificate Verification</span>
          </div>
        </div>

        <div className="nav-right">
          <div className="network-pill">
            <span className="status-dot"></span>
            Ethereum Sepolia
          </div>

          {account ? (
            <div className="wallet">
              {account.slice(0, 6)}...
              {account.slice(-4)}
            </div>
          ) : (
            <button
              className="connect-btn"
              onClick={connectWalletManually}
            >
              Connect Wallet
            </button>
          )}
        </div>
      </nav>

      <main>

        <section className="hero">
          <div className="hero-content">
            <span className="eyebrow">
              BLOCKCHAIN-BASED TRUST
            </span>

            <h1>
              Verify certificates with
              <span> blockchain confidence.</span>
            </h1>

            <p>
              CertiChain creates permanent certificate
              records on Ethereum Sepolia so anyone can
              verify authenticity without relying on paper
              documents.
            </p>

            <div className="hero-actions">
              <a
                href="#verify"
                className="primary-btn"
              >
                Verify a Certificate
              </a>

              <a
                href="#issue"
                className="secondary-btn"
              >
                Issue Certificate
              </a>
            </div>
          </div>

          <div className="hero-card">
            <div className="chain-icon">◆</div>

            <h3>On-chain verification</h3>

            <p>
              Certificate records are stored on Ethereum
              Sepolia.
            </p>

            <div className="chain-line">
              <span></span>
              <div>
                <small>NETWORK</small>
                <strong>Ethereum Sepolia</strong>
              </div>
            </div>

            <div className="chain-line">
              <span></span>
              <div>
                <small>STATUS</small>
                <strong>Blockchain Connected</strong>
              </div>
            </div>
          </div>
        </section>

        <section id="verify" className="section">

          <div className="section-heading">
            <span>PUBLIC VERIFICATION</span>

            <h2>Verify a certificate</h2>

            <p>
              Enter the certificate ID provided by the
              issuing institution.
            </p>
          </div>

          <div className="verify-box">

            <div className="input-wrapper">
              <label>Certificate ID</label>

              <input
                value={verifyId}
                onChange={(e) =>
                  setVerifyId(e.target.value)
                }
                placeholder="e.g. CERT-2026-0001"
              />
            </div>

            <button
              className="primary-btn full"
              onClick={verifyCertificate}
              disabled={loading}
            >
              {loading
                ? "Checking Blockchain..."
                : "Verify Certificate"}
            </button>

          </div>

          {verifyError && (
            <div className="alert error">
              <strong>Verification failed</strong>
              <span>{verifyError}</span>
            </div>
          )}

          {certificate && (
            <div className="certificate-result">

              <div
                className={
                  certificate.revoked
                    ? "result-banner revoked"
                    : "result-banner verified"
                }
              >
                <div className="result-icon">
                  {certificate.revoked ? "!" : "✓"}
                </div>

                <div>
                  <strong>
                    {certificate.revoked
                      ? "Certificate Revoked"
                      : "Certificate Verified"}
                  </strong>

                  <span>
                    {certificate.revoked
                      ? "This certificate has been revoked by the issuer."
                      : "This certificate exists on the blockchain."}
                  </span>
                </div>
              </div>

              <div className="details-grid">

                <Detail
                  label="Certificate ID"
                  value={certificate.certificateId}
                />

                <Detail
                  label="Student Name"
                  value={certificate.studentName}
                />

                <Detail
                  label="Course"
                  value={certificate.courseName}
                />

                <Detail
                  label="Institute"
                  value={certificate.instituteName}
                />

                <Detail
                  label="Issue Date"
                  value={certificate.issueDate}
                />

                <Detail
                  label="Issuer"
                  value={certificate.issuer}
                />

                <div className="detail full-detail">
                  <label>Certificate Hash</label>
                  <code>{certificate.certificateHash}</code>
                </div>

              </div>

              <a
                className="etherscan-link"
                href={`https://sepolia.etherscan.io/address/${CONTRACT_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
              >
                View Contract on Sepolia Etherscan ↗
              </a>

            </div>
          )}

        </section>

        <section id="issue" className="section issuer-section">

          <div className="section-heading">
            <span>INSTITUTION PORTAL</span>

            <h2>Issue a certificate</h2>

            <p>
              Create a permanent certificate record on
              Ethereum Sepolia.
            </p>
          </div>

          <div className="issuer-card">

            <div className="form-grid">

              <Input
                label="Certificate ID"
                name="certificateId"
                value={form.certificateId}
                onChange={updateForm}
                placeholder="CERT-2026-0002"
              />

              <Input
                label="Student Name"
                name="studentName"
                value={form.studentName}
                onChange={updateForm}
                placeholder="Student full name"
              />

              <Input
                label="Course Name"
                name="courseName"
                value={form.courseName}
                onChange={updateForm}
                placeholder="Artificial Intelligence"
              />

              <Input
                label="Institute Name"
                name="instituteName"
                value={form.instituteName}
                onChange={updateForm}
                placeholder="Institute name"
              />

            </div>

            <div className="hash-area">

              <div className="hash-header">
                <label>Certificate Hash</label>

                <button
                  className="generate-btn"
                  onClick={generateCertificateHash}
                >
                  Generate Hash
                </button>
              </div>

              <div className="hash-box">
                {generatedHash ||
                  "Hash will be generated automatically from certificate data."}
              </div>

              <small>
                The hash is generated using Keccak-256.
              </small>

            </div>

            <button
              className="primary-btn full"
              onClick={issueCertificate}
              disabled={loading}
            >
              {loading
                ? "Processing..."
                : "Issue Certificate on Blockchain"}
            </button>

            {issueMessage && (
              <div className="alert info">
                {issueMessage}
              </div>
            )}

          </div>

        </section>

        <section className="section revoke-section">

          <div className="section-heading">
            <span>ISSUER CONTROL</span>

            <h2>Revoke a certificate</h2>

            <p>
              Permanently mark an issued certificate as
              revoked on-chain.
            </p>
          </div>

          <div className="revoke-card">

            <div className="input-wrapper">
              <label>Certificate ID</label>

              <input
                value={revokeId}
                onChange={(e) =>
                  setRevokeId(e.target.value)
                }
                placeholder="CERT-2026-0001"
              />
            </div>

            <button
              className="danger-btn"
              onClick={revokeCertificate}
              disabled={loading}
            >
              Revoke Certificate
            </button>

            {revokeMessage && (
              <div className="alert info">
                {revokeMessage}
              </div>
            )}

          </div>

        </section>

        <section className="contract-section">

          <div>
            <span>SMART CONTRACT</span>

            <h3>CertiChain Blockchain Record</h3>

            <p>
              Live on Ethereum Sepolia
            </p>
          </div>

          <div className="contract-address">
            <code>{CONTRACT_ADDRESS}</code>

            <button
              onClick={() =>
                navigator.clipboard.writeText(
                  CONTRACT_ADDRESS
                )
              }
            >
              Copy
            </button>
          </div>

          <a
            href={`https://sepolia.etherscan.io/address/${CONTRACT_ADDRESS}`}
            target="_blank"
            rel="noreferrer"
          >
            Open on Sepolia Etherscan ↗
          </a>

        </section>

      </main>

      <footer>
        <strong>CertiChain</strong>
        <span>Blockchain Certificate Verification</span>
        <span>Ethereum Sepolia</span>
      </footer>

    </div>
  );
}

function Input({
  label,
  name,
  value,
  onChange,
  placeholder
}) {
  return (
    <div className="input-wrapper">
      <label>{label}</label>

      <input
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
      />
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div className="detail">
      <label>{label}</label>
      <strong>{value}</strong>
    </div>
  );
}

export default App;